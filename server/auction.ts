import {franchise,purchase,eligible,type Entry} from '../shared/squads.js'
import type { Player, Team, TeamCode } from '../shared/types.js'

export type Tier = { fromLakh: number; stepLakh: number }
export interface PreviewSettings { capped:number; uncapped:number; fast:number }
export interface AuctionConfig {
  preview:PreviewSettings
  increments: readonly Tier[]
  openingMs: number
  resetMs: number
  callMs: number
}
export const defaults: AuctionConfig = {
  preview:{capped:25,uncapped:10,fast:5},
  openingMs: 20000, resetMs: 10000, callMs: 2000,
  increments: [
    { fromLakh: 0, stepLakh: 5 },
    { fromLakh: 100, stepLakh: 10 },
    { fromLakh: 200, stepLakh: 20 },
    { fromLakh: 500, stepLakh: 25 }
  ]
}

export function nextBid(current: number, tiers = defaults.increments) {
  const tier = tiers.findLast(t => current >= t.fromLakh)
  if (!tier) throw new Error('Missing increment tier')
  return current + tier.stepLakh
}

export function maxAllowedBid(team: Pick<Team, 'players' | 'purseLakh'>) {
  const remaining = Math.max(0, 18 - team.players - 1)
  return Math.max(0, team.purseLakh - 30 * remaining)
}

type Phase = 'LOBBY' | 'LIVE' | 'PREVIEW' | 'LOT_ACTIVE' | 'SOLD' | 'UNSOLD' | 'BREAK' | 'COMPLETE'
import {rates,type Speed} from '../shared/speed.js'
type Bid = { team: TeamCode; amountLakh: number }
type Call = 'GOING_ONCE' | 'GOING_TWICE'
type Detail = { type: Call } | ({ type: 'BID' | 'SOLD' } & Bid)
  | { type: 'UNSOLD'; reason: 'timeout' | 'skip' | 'skip_set' | 'end' }
export type AuctionEvent = Detail & {
  listNo: number
  round: 'main' | 'accelerated'
  elapsedMs: number
}

function positive(n: number) {
  return Number.isSafeInteger(n) && n > 0
}

export class Auction {
  private readonly config: AuctionConfig
  private readonly teams: ReturnType<typeof franchise>[]
  private readonly pool: Player[]
  private readonly retry: Player[] = []
  private readonly log: AuctionEvent[] = []
  private cursor = 0
  private phase: Phase = 'LOBBY'
  private paused = false
  private speed: Speed = 'normal'
  private leader: Bid | null = null
  private call: Call | null = null
  private remaining = 0
  private elapsed = 0
  private omitUncapped=false

  constructor(players: readonly Player[], teams: readonly (Team & {squad?:Entry[]})[], options: Partial<AuctionConfig> = {}) {
    this.config = structuredClone({ ...defaults, ...options })
    this.configurePreview(this.config.preview)
    const { increments, openingMs, resetMs, callMs } = this.config
    if (![openingMs, resetMs, callMs].every(positive) || increments[0]?.fromLakh !== 0 ||
      increments.some((t, i) => !positive(t.stepLakh) || !Number.isSafeInteger(t.fromLakh) ||
        (i > 0 && t.fromLakh <= increments[i - 1].fromLakh))) throw new Error('Invalid configuration')
    this.pool = players.filter(eligible).map(p => ({ ...p })).sort((a,b) => a.setNo - b.setNo || a.listNo - b.listNo)
    this.teams = teams.map(t => franchise(t,t.squad?.map(p=>({...p}))))
    if (new Set(players.map(p => p.listNo)).size !== players.length ||
      players.some(p => !positive(p.reservePriceLakh))) throw new Error('Invalid player pool')
    if (new Set(teams.map(t => t.code)).size !== teams.length ||
      teams.some(t => t.maxPlayers !== 25 || t.players + t.slots !== 25 ||
        ![t.players,t.slots,t.purseLakh,t.overseasSlots].every(v => Number.isSafeInteger(v) && v >= 0)
        || t.overseasSlots > 8)) throw new Error('Invalid teams')
  }

  private get player() { return this.pool[this.cursor] }
  private get rate() { return rates[this.speed] }
  get previewing(){return this.phase==='PREVIEW'}
  private get reviewMs(){
    const key=this.rate>1?'fast':this.player.capStatus==='Capped'?'capped':'uncapped'
    return this.config.preview[key]*1000*(this.rate>1?2/this.rate:1)
  }
  configurePreview(settings:PreviewSettings){
    if(!settings||![settings.capped,settings.uncapped,settings.fast].every(n=>positive(n)&&n<=120))
      throw Error('Preview seconds must be integers from 1 to 120')
    const fraction=this.previewing?this.remaining/this.reviewMs:0
    const {capped,uncapped,fast}=settings
    this.config.preview={capped,uncapped,fast}
    if(this.previewing)this.remaining=fraction*this.reviewMs
  }
  private get price() {
    return this.leader ? nextBid(this.leader.amountLakh, this.config.increments) : this.player.reservePriceLakh
  }

  snapshot() {
    return structuredClone({
      phase: this.phase, paused: this.paused, speed: this.speed,
      player: this.phase === 'COMPLETE' ? null : this.player ?? null,
      round: this.round, leader: this.leader, call: this.call,
      remainingMs: this.previewing?this.remaining:this.remaining / this.rate,
      preview:this.config.preview,previewMs:this.previewing?this.reviewMs:0,
      remainingSet:this.phase==='COMPLETE'?[]:this.pool.slice(this.cursor+1)
        .filter(p=>p.setNo===this.player?.setNo).map(p=>p.listNo),
      upcoming:this.pool.slice(this.cursor+1,this.cursor+4).map(p=>p.listNo),
      nextBidLakh: this.phase === 'LOT_ACTIVE' ? this.price : null,
      teams: this.teams.map(t => ({ ...t, overseasPlayers: 8 - t.overseasSlots,
        maxAllowedBid: maxAllowedBid(t) })),
      eventCount: this.log.length
      ,omitUncapped:this.omitUncapped
    })
  }

  history(from = 0): AuctionEvent[] { return structuredClone(this.log.slice(from)) }
  private round: AuctionEvent['round'] = 'main'

  private record(detail: Detail) {
    this.log.push({ ...detail, listNo: this.player.listNo, round: this.round, elapsedMs: this.elapsed })
  }

  private require(...allowed: Phase[]) {
    if (this.paused || !allowed.includes(this.phase)) throw new Error('Action unavailable')
  }

  start() {
    this.require('LOBBY')
    this.phase = this.pool.length ? 'LIVE' : 'COMPLETE'
  }

  advance() {
    this.require('LIVE', 'BREAK', 'SOLD', 'UNSOLD')
    if (this.phase === 'SOLD' || this.phase === 'UNSOLD') {
      const previous = this.player
      this.cursor++
      this.leader = null
      if (!this.player) {
        if (!this.retry.length || this.round === 'accelerated') {
          this.phase = 'COMPLETE'
          return
        }
        this.pool.push(...this.retry)
        this.round = 'accelerated'
        this.phase = 'BREAK'
        return
      }
      if (this.round === 'main' && previous.setNo !== this.player.setNo) {
        this.phase = 'BREAK'
        return
      }
    }
    this.phase='PREVIEW'
    this.remaining=this.reviewMs
  }

  skipPreview(){
    this.require('PREVIEW')
    this.phase = 'LOT_ACTIVE'
    this.remaining = this.config.openingMs
  }

  bid(team: TeamCode, amountLakh: number) {
    this.require('LOT_ACTIVE')
    const t = this.teams.find(t => t.code === team)
    if (!t) throw new Error('Unknown team')
    if (this.leader?.team === team) throw new Error('Already leading')
    if (!positive(amountLakh) || amountLakh !== this.price) throw new Error('Wrong price')
    if (t.players >= 25) throw new Error('Squad full')
    if (this.player.isOverseas && !t.overseasSlots) throw new Error('Overseas limit')
    if (amountLakh > t.purseLakh) throw new Error('Insufficient purse')
    if (amountLakh > maxAllowedBid(t)) throw new Error('Minimum squad reserve')
    this.leader = { team, amountLakh }
    this.call = null
    this.remaining = this.config.resetMs
    this.record({ type: 'BID', ...this.leader })
    return this.history(this.log.length - 1)
  }

  tick(ms: number): AuctionEvent[] {
    if (!Number.isFinite(ms) || ms < 0) throw new Error('Invalid elapsed time')
    if(this.paused)return []
    if(this.previewing){
      const used=Math.min(ms,this.remaining)
      this.remaining-=used
      this.elapsed+=used
      ms-=used
      if(this.remaining>0)return []
      this.skipPreview()
    }
    if (this.phase !== 'LOT_ACTIVE') return []
    const before = this.log.length
    // Consume each boundary even when one delayed tick spans both calls.
    while (ms >= this.remaining / this.rate) {
      const delay = this.remaining / this.rate
      this.elapsed += delay
      ms -= delay
      if (this.call === 'GOING_TWICE') {
        this.close('timeout')
        return this.history(before)
      }
      this.call = this.call ? 'GOING_TWICE' : 'GOING_ONCE'
      this.record({ type: this.call })
      this.remaining = this.config.callMs
    }
    this.remaining -= ms * this.rate
    this.elapsed += ms
    return before === this.log.length ? [] : this.history(before)
  }

  private close(reason: 'timeout' | 'skip' | 'skip_set' | 'end') {
    this.remaining = 0
    this.call = null
    if (this.leader) {
      const bid = this.leader
      const t = this.teams.find(t => t.code === bid.team)!
      t.purseLakh -= bid.amountLakh
      t.squad.push(purchase(this.player,bid.amountLakh))
      this.phase = 'SOLD'
      this.record({ type: 'SOLD', ...bid })
    } else {
      this.phase = 'UNSOLD'
      this.record({ type: 'UNSOLD', reason })
      if (this.round === 'main' && reason !== 'end' && reason !== 'skip_set' && !(this.omitUncapped&&this.player.capStatus==='Uncapped')) this.retry.push(this.player)
    }
  }

  pause() {
    this.require('LIVE', 'PREVIEW', 'LOT_ACTIVE', 'SOLD', 'UNSOLD', 'BREAK')
    this.paused = true
  }
  resume() { this.paused = false }
  setSpeed(speed: Speed) {
    const fraction=this.previewing?this.remaining/this.reviewMs:0
    this.speed = speed
    if(this.previewing)this.remaining=fraction*this.reviewMs
  }
  skip() {
    this.require('PREVIEW','LOT_ACTIVE')
    this.close('skip')
    return this.history(this.log.length - 1)
  }
  skipSet(){
    this.require('PREVIEW','LOT_ACTIVE','BREAK')
    const set=this.player.setNo
    const start=this.cursor+1
    let end=start
    while(end<this.pool.length&&this.pool[end].setNo===set)end++
    this.pool.splice(start,end-start)
    if(this.phase==='BREAK'){
      this.phase='UNSOLD'
      this.advance()
      return
    }
    // Settle the current bid but keep skipped lots out of accelerated bidding.
    this.close('skip_set')
  }
  skipUncapped(){
    this.require('PREVIEW','LOT_ACTIVE','BREAK','SOLD','UNSOLD')
    if(this.omitUncapped)return
    this.omitUncapped=true
    const keep=(p:Player)=>p.capStatus!=='Uncapped'
    this.retry.splice(0,this.retry.length,...this.retry.filter(keep))
    const start=this.cursor+1
    this.pool.splice(start,this.pool.length,...this.pool.slice(start).filter(keep))
    if(keep(this.player))return
    if(this.phase==='PREVIEW'||this.phase==='LOT_ACTIVE')this.close('skip')
    else if(this.phase==='BREAK'){
      this.phase='UNSOLD'
      this.advance()
    }
  }
  end() {
    const before = this.log.length
    if (this.phase === 'LOT_ACTIVE') this.close('end')
    this.paused = false
    this.remaining=0
    this.phase = 'COMPLETE'
    this.leader = null
    return this.history(before)
  }
}
