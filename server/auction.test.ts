import { describe, expect, it } from 'vitest'
import { players, teams } from '../shared/index'
import { Auction, maxAllowedBid, nextBid } from './auction'
import {retained} from '../shared/squads'
function fixture(t:Team){
  const base=retained(t.code)
  return {...t,squad:Array.from({length:t.players},(_,i)=>({...base[i%base.length],isOverseas:i<8-t.overseasSlots}))}
}
import type { Team } from '../shared/types'

const player = { ...players[0], reservePriceLakh: 30 }
function open(team: Partial<Team> = {}, overseas = true) {
  const a = new Auction([{ ...player, isOverseas: overseas }], [fixture({ ...teams[0], ...team }), teams[1]])
  a.start()
  a.advance()
  if(a.previewing)a.skipPreview()
  return a
}

describe('bid ladder', () => {
  it.each([[30,35],[95,100],[99,104],[100,110],[199,209],[200,220],[499,519],[500,525],[900,925]])(
    '%i becomes %i', (price, expected) => expect(nextBid(price)).toBe(expected))
  it('uses custom tiers and timers', () => {
    const a = new Auction([player], teams, { openingMs: 100, resetMs: 50, callMs: 5,
      increments: [{ fromLakh: 0, stepLakh: 7 }] })
    a.start()
    a.advance()
    if(a.previewing)a.skipPreview()
    a.tick(99)
    a.bid('LSG', 30)
    expect(a.snapshot()).toMatchObject({ nextBidLakh: 37, remainingMs: 50 })
    a.tick(60)
    expect(a.snapshot().phase).toBe('SOLD')
  })
  it('requires exact price and alternating leaders without resetting on rejection', () => {
    const a = open()
    expect(() => a.bid('LSG', 35)).toThrow('price')
    a.bid('LSG', 30)
    a.tick(500)
    expect(() => a.bid('LSG', 35)).toThrow('leading')
    expect(() => a.bid('KKR', 40)).toThrow('price')
    expect(a.snapshot().remainingMs).toBe(9500)
    a.bid('KKR', 35)
    a.bid('LSG', 40)
    expect(a.history().map(e => e.type)).toEqual(['BID','BID','BID'])
  })
})

describe('budgets and squads', () => {
  it('reserves 30 per missing player after this purchase', () => {
    expect(maxAllowedBid({ players: 15, purseLakh: 100 })).toBe(40)
    expect(maxAllowedBid({ players: 17, purseLakh: 100 })).toBe(100)
    expect(() => open({ players: 16, slots: 9, purseLakh: 59 }).bid('LSG',30)).toThrow('reserve')
    open({ players: 16, slots: 9, purseLakh: 60 }).bid('LSG',30)
  })
  it('enforces purse, squad and overseas limits independently', () => {
    expect(() => open({ purseLakh: 29 }).bid('LSG',30)).toThrow('purse')
    expect(() => open({ players: 25, slots: 0 }).bid('LSG',30)).toThrow('full')
    expect(() => open({ overseasSlots: 0 }).bid('LSG',30)).toThrow('Overseas')
    const a = open({ overseasSlots: 0, purseLakh: 30 }, false)
    a.bid('LSG',30)
    a.tick(14000)
    expect(a.snapshot().teams[0]).toMatchObject({ overseasPlayers: 8, purseLakh: 0 })
  })
  it('charges only the winner exactly once and enforces the last overseas slot', () => {
    const a = new Auction([player,players[1]], [teams[0],fixture({ ...teams[1], overseasSlots: 1 })])
    a.start()
    a.advance()
    if(a.previewing)a.skipPreview()
    a.bid('LSG',30)
    a.bid('KKR',35)
    a.tick(90000)
    a.tick(90000)
    expect(a.snapshot().teams[0]).toMatchObject(teams[0])
    expect(a.snapshot().teams[1]).toMatchObject({ players:18, slots:7, purseLakh:4130, overseasSlots:0 })
    a.advance()
    if(a.previewing)a.skipPreview()
    expect(() => a.bid('KKR',200)).toThrow('Overseas')
  })
})

describe('clock and controls', () => {
  it('allows a last-second bid and restarts both calls', () => {
    const a = open()
    a.tick(19999)
    expect(a.history()).toEqual([])
    a.tick(1)
    expect(a.snapshot().call).toBe('GOING_ONCE')
    a.tick(2000)
    expect(a.snapshot().call).toBe('GOING_TWICE')
    a.bid('LSG',30)
    expect(a.snapshot().call).toBeNull()
    a.tick(13999)
    expect(a.snapshot().phase).toBe('LOT_ACTIVE')
    a.tick(1)
    expect(a.history().map(e => e.type)).toEqual([
      'GOING_ONCE','GOING_TWICE','BID','GOING_ONCE','GOING_TWICE','SOLD'])
    expect(a.history(5)[0]).toMatchObject({ elapsedMs:36000, amountLakh:30, team:'LSG' })
    expect(() => a.bid('KKR',35)).toThrow()
    a.advance()
    if(a.previewing)a.skipPreview()
    expect(a.snapshot().phase).toBe('COMPLETE')
  })
  it('freezes progress and rescales remaining time', () => {
    const a = open()
    a.tick(4000)
    a.pause()
    a.tick(50000)
    expect(() => a.bid('LSG',30)).toThrow()
    expect(() => a.skip()).toThrow()
    a.resume()
    a.setSpeed('fast')
    expect(a.snapshot().remainingMs).toBe(8000)
    a.tick(10000)
    expect(a.snapshot().phase).toBe('UNSOLD')
  })
  it('settles an active leader even on an early end', () => {
    const a = open()
    a.bid('LSG',30)
    a.pause()
    a.end()
    a.end()
    expect(a.history().map(e => e.type)).toEqual(['BID','SOLD'])
    expect(a.snapshot().phase).toBe('COMPLETE')
    expect(() => a.advance()).toThrow()
  })
  it('skips to unsold and allows an accelerated sale', () => {
    const a = open()
    a.skip()
    a.advance()
    if(a.previewing)a.skipPreview()
    expect(a.snapshot()).toMatchObject({ phase:'BREAK', round:'accelerated' })
    a.advance()
    if(a.previewing)a.skipPreview()
    a.bid('LSG',30)
    a.skip()
    a.advance()
    if(a.previewing)a.skipPreview()
    expect(a.snapshot().phase).toBe('COMPLETE')
    expect(a.history().at(-1)).toMatchObject({ type:'SOLD', round:'accelerated' })
  })
  it('runs all 281 lots twice in order with 38 set breaks and one retry break', () => {
    const a = new Auction([...players].reverse(), teams)
    expect(a.snapshot().phase).toBe('LOBBY')
    a.start()
    expect(a.snapshot().phase).toBe('LIVE')
    let breaks = 0
    for (let i=0; i<562; i++) {
      a.advance()
      if(a.previewing)a.skipPreview()
      if (a.snapshot().phase === 'BREAK') {
        breaks++
        a.advance()
        if(a.previewing)a.skipPreview()
      }
      a.tick(24000)
    }
    a.advance()
    if(a.previewing)a.skipPreview()
    expect(a.snapshot().phase).toBe('COMPLETE')
    expect(breaks).toBe(39)
    const lots = a.history().filter(e => e.type === 'UNSOLD')
    expect(lots.map(e => e.listNo)).toEqual([...players,...players].map(p => p.listNo))
  })
})

  it('returns ordered events isolated from stored history and snapshots', () => {
    const a = open()
    const events = a.tick(24000)
    expect(events.map(e => e.type)).toEqual(['GOING_ONCE','GOING_TWICE','UNSOLD'])
    events[0].listNo = 500
    a.snapshot().teams[0].players = 25
    expect(a.history()[0].listNo).toBe(1)
    expect(a.snapshot().teams[0].players).toBe(17)
    expect(a.tick(100)).toEqual([])
  })
  it('excludes sold players from the retry queue', () => {
    const a = new Auction(players.slice(0,2),teams)
    a.start()
    a.advance()
    if(a.previewing)a.skipPreview()
    a.bid('LSG',200)
    a.tick(14000)
    a.advance()
    if(a.previewing)a.skipPreview()
    a.skip()
    a.advance()
    if(a.previewing)a.skipPreview()
    expect(a.snapshot()).toMatchObject({ phase:'BREAK', round:'accelerated', player:{ listNo:2 } })
    a.advance()
    if(a.previewing)a.skipPreview()
    a.skip()
    a.advance()
    if(a.previewing)a.skipPreview()
    expect(a.snapshot().phase).toBe('COMPLETE')
  })
describe('stats review',()=>{
  it('locks bids until the full clock expires and handles a delayed tick',()=>{
    const a=new Auction([players[0]],teams)
    a.start()
    a.advance()
    expect(a.snapshot()).toMatchObject({phase:'PREVIEW',remainingMs:25000,nextBidLakh:null})
    expect(()=>a.bid('MI',200)).toThrow()
    a.tick(24999)
    expect(a.previewing).toBe(true)
    a.tick(151)
    expect(a.snapshot()).toMatchObject({phase:'LOT_ACTIVE',remainingMs:19850})
  })
  it('respects uncapped timing, pause, speed, host settings and skip',()=>{
    const a=new Auction([players[30]],teams)
    a.start()
    a.advance()
    expect(a.snapshot().remainingMs).toBe(10000)
    a.tick(2000)
    a.pause()
    a.tick(60000)
    a.setSpeed('fast')
    expect(a.snapshot().remainingMs).toBe(4000)
    a.resume()
    a.configurePreview({capped:15,uncapped:8,fast:10})
    expect(a.snapshot().remainingMs).toBe(8000)
    expect(()=>a.configurePreview({capped:0,uncapped:8,fast:10})).toThrow()
    a.skipPreview()
    expect(a.snapshot()).toMatchObject({phase:'LOT_ACTIVE',remainingMs:10000})
  })
})
describe('shortened auction',()=>{
  const talent={...players[30],capStatus:'Uncapped' as const}
  it('settles a leading uncapped bid and drops future uncapped lots and retries',()=>{
    const a=new Auction([talent,players[31],players[32],players[70]],teams)
    a.start()
    a.advance()
    a.skip()
    a.advance()
    a.skipPreview()
    a.bid('MI',players[31].reservePriceLakh)
    a.skipUncapped()
    expect(a.snapshot()).toMatchObject({phase:'SOLD',omitUncapped:true,upcoming:[72]})
    a.advance()
    expect(a.snapshot().phase).toBe('BREAK')
    a.advance()
    a.skipPreview()
    a.bid('LSG',players[70].reservePriceLakh)
    a.skip()
    a.advance()
    expect(a.snapshot().phase).toBe('COMPLETE')
  })
  it('keeps capped retries when filtering from a set break',()=>{
    const a=new Auction([players[0],talent,players[70]],teams)
    a.start()
    a.advance()
    a.skip()
    a.advance()
    a.skipUncapped()
    expect(a.snapshot()).toMatchObject({phase:'BREAK',player:{listNo:72}})
    a.advance()
    a.skip()
    a.advance()
    expect(a.snapshot()).toMatchObject({round:'accelerated',player:{listNo:1},upcoming:[72]})
  })
})

it('seeds DC, skips withdrawals and settles once into an isolated snapshot',()=>{
  const a=new Auction(players,teams)
  const dc=()=>a.snapshot().teams.find(t=>t.code==='DC')!
  expect(players).toHaveLength(281)
  expect(players.some(p=>p.listNo===3)).toBe(false)
  expect(dc().squad).toHaveLength(16)
  expect(dc().overseasPlayers).toBe(4)
  a.start();a.advance();a.skipPreview()
  a.bid('DC',200);a.skip()
  expect(dc().squad.at(-1)).toMatchObject({source:'auction',priceLakh:200,listNo:1})
  expect(dc()).toMatchObject({players:17,slots:8,purseLakh:3750,overseasPlayers:5})
  dc().squad.pop()
  expect(dc().squad).toHaveLength(17)
  for(const team of a.snapshot().teams){
    expect(team.squad.filter(p=>p.source==='retained'&&p.isOverseas)).toHaveLength(8-teams.find(t=>t.code===team.code)!.overseasSlots)
  }
})
