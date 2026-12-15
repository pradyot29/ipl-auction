import { BotDesk, type Plan } from './bots.js'
import { sameOrigin } from './origin.js'
import { cleanName, emojis } from '../shared/protocol.js'
import { randomBytes, randomInt } from 'node:crypto'
import type { Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import { Auction } from './auction.js'
import pool from '../shared/data/players.json' with { type: 'json' }
import franchises from '../shared/data/teams.json' with { type: 'json' }
import type { Player, Team } from '../shared/types.js'
import type { Intent, Member, Requests, State, Updates } from '../shared/protocol.js'

type Client = Socket<Requests, Updates>
type Seat = Omit<Member, 'online'> & { token: string; socket?: Client; bids:number[]; lastReaction?:number }
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const ttl = 6 * 3600000
function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message)
}

class Room {
  auction = new Auction(pool as Player[], franchises as Team[])
  seats: Seat[] = []
  last: number
  activity: number
  private botAt = Infinity
  private pending?: Plan
  private transition = 0
  private reactions: State['reactions'] = []
  private sales: State['sales'] = []
  private logged = 0
  private revision = 0

  constructor(public code: string, public capacity: number, now: number, private desk: BotDesk) {
    this.last = this.activity = now
  }

  private bots() {
    if (this.seats.length < this.capacity || this.seats.some(s => !s.team)) return []
    return (franchises as Team[]).filter(t => !this.seats.some(s => s.team === t.code && !s.bot))
      .map(t => t.code)
  }

  publish() {
    const game = this.auction.snapshot()
    for (const e of this.auction.history(this.logged)) {
      if (e.type === 'SOLD') this.sales.push({listNo:e.listNo,team:e.team,amountLakh:e.amountLakh})
    }
    this.logged = game.eventCount
    const duration = game.phase === 'LOT_ACTIVE'||game.phase==='PREVIEW' ? game.remainingMs : this.transition
    const state: State = {
      revision:++this.revision,
      game, code: this.code, host: this.seats[0].name, capacity: this.capacity,
      needs:Object.fromEntries(game.teams.map(t=>[t.code,this.desk.neededRoles(t.code)])),
      members: this.seats.map(({ name, team, ready, bot, socket }) =>
        ({ name, team, ready, bot, online: !!socket })),
      bots: this.bots(), serverNow: this.last,
      endsAt: game.paused || !duration ? null : this.last + duration,
      recent: this.auction.history(Math.max(0, game.eventCount - 24)),
      sales:this.sales, reactions:this.reactions
    }
    for (const seat of this.seats) seat.socket?.emit('state', state)
  }

  private schedule() {
    const game = this.auction.snapshot()
    const fast = game.speed === 'fast'
    this.transition = game.phase === 'BREAK' ? (fast ? 2500 : 5000)
      : ['SOLD','UNSOLD'].includes(game.phase) ? (fast ? 1250 : 2500) : 0
    this.desk.settle(game)
    this.queueBot(game)
  }

  private queueBot(game = this.auction.snapshot()) {
    this.pending = this.desk.plan(game,this.bots())
    this.botAt = this.pending ? this.last + this.pending.delayMs : Infinity
  }

  private tryBot(game: State['game']) {
    const plan = this.pending
    if (!plan || game.paused || game.phase !== 'LOT_ACTIVE') return false
    if (game.nextBidLakh !== plan.price || !this.bots().includes(plan.team) ||
        game.leader?.team === plan.team || plan.price > plan.ceiling) {
      this.queueBot(game)
      return false
    }
    this.auction.bid(plan.team,plan.price)
    this.schedule()
    return true
  }

  sync(now: number) {
    const delta = Math.max(0, now - this.last)
    this.last = now
    if (this.transition) {
      if (this.auction.snapshot().paused) return
      this.transition -= delta
      if (this.transition > 0) return
      this.auction.advance()
      this.schedule()
    } else {
      const reviewing=this.auction.previewing
      const events = this.auction.tick(delta)
      if(reviewing&&!this.auction.previewing)this.schedule()
      else if (events.length) {
        if (this.auction.snapshot().phase !== 'LOT_ACTIVE') this.schedule()
      } else {
        if (now < this.botAt) return
        const game = this.auction.snapshot()
        if (game.paused || game.phase !== 'LOT_ACTIVE' || !this.tryBot(game)) return
      }
    }
    this.activity = now
    this.publish()
  }

  act(s: Seat, a: Intent) {
    const g = this.auction.snapshot()
    const lobby = g.phase === 'LOBBY'
    const host = this.seats[0] === s
    switch (a.type) {
      case 'react':
        check(s.team && typeof a.emoji==='string' && emojis.includes(a.emoji), 'Invalid reaction')
        check(s.lastReaction===undefined||this.last-s.lastReaction>=900,'Wait a second')
        s.lastReaction=this.last
        this.reactions = [{name:s.name,emoji:a.emoji,at:this.last},...this.reactions].slice(0,12)
        break
      case 'pick':
        check(lobby && !s.team && !s.bot, 'Franchise locked')
        check(g.teams.some(t => t.code === a.team), 'Unknown franchise')
        check(!this.seats.some(m => m.team === a.team), 'Already claimed')
        s.team = a.team
        break
      case 'ready':
        check(lobby && s.team && !s.bot, 'Pick a franchise first')
        s.ready = true
        break
      case 'place_bid':
        check(!this.auction.previewing,'Bidding locked during preview')
        check(!g.paused,'Auction paused')
        check(s.team && !s.bot, 'No human franchise')
        check(Number.isSafeInteger(a.amountLakh)&&a.amountLakh>0,'Invalid bid')
        check(g.phase === 'LOT_ACTIVE' && a.listNo === g.player?.listNo && a.round === g.round,
          'Lot closed')
        check(a.amountLakh === g.nextBidLakh, 'Outbid — refresh your bid')
        this.auction.bid(s.team, a.amountLakh)
        this.schedule()
        break
      default:
        check(host, 'Host only')
        check(g.phase !== 'COMPLETE', 'Auction complete')
        switch (a.type) {
          case 'skip_set':
            check(g.player?.setNo===a.setNo&&g.round===a.round,'Set changed')
            this.auction.skipSet()
            this.schedule()
            break
          case 'skip_uncapped':
            this.auction.skipUncapped()
            if(g.phase!==this.auction.snapshot().phase||g.player?.listNo!==this.auction.snapshot().player?.listNo)this.schedule()
            break
          case 'settings': this.auction.configurePreview(a.preview);break
          case 'skip_preview': this.auction.skipPreview();this.schedule();break
          case 'start':
            check(lobby && this.seats.length === this.capacity &&
              this.seats.every(m => m.bot || (m.ready && m.socket)), 'Waiting for ready players')
            this.auction.start()
            this.auction.advance()
            this.schedule()
            break
          case 'replace': {
            const target = this.seats.find(m => m.team && m.team === a.team)
            check(target && !target.socket && !target.bot, 'Choose an offline franchise')
            target.bot = true
            this.queueBot()
            break
          }
          case 'pause': this.auction.pause(); break
          case 'resume':
            check(g.paused, 'Not paused')
            this.auction.resume()
            this.queueBot()
            break
          case 'speed':
            check(a.speed === 'normal' || a.speed === 'fast', 'Invalid speed')
            if (a.speed !== g.speed) {
              this.transition *= a.speed === 'fast' ? 0.5 : 2
              this.auction.setSpeed(a.speed)
              this.queueBot()
            }
            break
          case 'skip': this.auction.skip(); this.schedule(); break
          case 'end': this.auction.end(); this.transition = 0; this.botAt = Infinity; break
          default: throw new Error('Invalid intent')
        }
    }
  }
}

export function attachRooms(http: HttpServer, now = Date.now, random = Math.random) {
  // WebSocket upgrades also need an origin check, independent of browser CORS.
  const io = new Server<Requests, Updates>(http, {
    maxHttpBufferSize:8192, pingInterval:5000, pingTimeout:8000,
    allowRequest:(req,accept)=>accept(null,sameOrigin(req))
  })
  const rooms = new Map<string, Room>()
  function expire(room: Room, time: number) {
    if (time - room.activity < ttl) return false
    rooms.delete(room.code)
    for (const seat of room.seats) {
      seat.socket?.emit('expired')
      seat.socket = undefined
    }
    return true
  }
  function pump() {
    const time = now()
    for (const room of rooms.values()) if (!expire(room, time)) room.sync(time)
  }
  const timer = setInterval(pump, 100)
  timer.unref()
  http.once('close', () => clearInterval(timer))

  io.on('connection', socket => {
    let membership: { room: Room; seat: Seat } | undefined
    socket.on('clock', ack => { if (typeof ack === 'function') ack(now()) })
    socket.on('intent', (a, ack) => {
      if (typeof ack !== 'function') return
      try {
        const time = now()
        check(a && typeof a.type === 'string', 'Invalid request')
        if (a.type === 'create' || a.type === 'join') {
          check(!membership || membership.seat.socket !== socket, 'Already joined')
          check(typeof a.name==='string'&&a.name.length<=96&&!/[\p{Cc}\p{Cf}]/u.test(a.name),'Invalid name')
          const name=cleanName(a.name)
          check(name.length<=24 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._’'-]*$/u.test(name),
            'Use 1–24 letters or numbers with spaces, apostrophes, dots, underscores or hyphens.')
          let room: Room
          if (a.type === 'create') {
            check(Number.isInteger(a.capacity) && a.capacity >= 1 && a.capacity <= 10, 'Choose 1–10 humans')
            let code: string
            do {
              code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
            } while (rooms.has(code))
            room = new Room(code, a.capacity, time, new BotDesk(random))
            rooms.set(code, room)
          } else {
            const found = typeof a.code === 'string' && rooms.get(a.code.trim().toUpperCase())
            check(found && !expire(found, time), 'Room not found or expired. Check the code or ask the host for a new link.')
            room = found
          }
          room.sync(time)
          let seat = room.seats.find(m => m.name.toLowerCase() === name.toLowerCase())
          if (seat) {
            check(a.type === 'join' && seat.token === a.token, 'Name reserved — use your original session')
            check(!seat.bot, 'Host assigned this franchise to a bot')
            seat.socket?.emit('displaced')
          } else {
            check(room.seats.length < room.capacity && room.auction.snapshot().phase === 'LOBBY', 'Room full')
            seat = { name, team: null, ready: false, bot: false, bids:[], token: randomBytes(32).toString('hex') }
            room.seats.push(seat)
          }
          seat.socket = socket
          membership = { room, seat }
        } else {
          check(membership && membership.seat.socket === socket, 'Join first')
          check(!expire(membership.room, time), 'Room expired')
          if(a.type==='place_bid'){
            // Per seat, so reconnecting cannot reset the sliding window.
            const seat=membership.seat
            seat.bids=seat.bids.filter(at=>time-at<1000)
            check(seat.bids.length<5,'Too many bids. Wait a second.')
            seat.bids.push(time)
          }
          membership.room.sync(time)
          membership.room.act(membership.seat, a)
        }
        const { room, seat } = membership
        room.activity = time
        ack({ code: room.code, token: seat.token, name: seat.name })
        room.publish()
      } catch (error) {
        ack({ error: error instanceof Error ? error.message : 'Invalid request' })
      }
    })
    socket.on('disconnect', () => {
      if (!membership || membership.seat.socket !== socket) return
      const { room, seat } = membership
      seat.socket = undefined
      if (!seat.team && seat !== room.seats[0]) room.seats.splice(room.seats.indexOf(seat), 1)
      room.sync(now())
      room.publish()
    })
  })
  return { io, pump }
}
