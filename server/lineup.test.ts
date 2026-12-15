import {expect,it} from 'vitest'
import {players,teams} from '../shared/index'
import {lineup} from '../shared/lineup'
import {retained,purchase} from '../shared/squads'
import {Auction} from './auction'

it.each(teams)('selects distinct starters and four usable alternatives for $code',t=>{
  const base=retained(t.code)
  const star=purchase(players[0],3500)
  for(const squad of [base,[...base,star]]){
    const {xi,subs}=lineup(squad)
    expect(xi).toHaveLength(11)
    expect(subs).toHaveLength(4)
    expect(new Set([...xi,...subs])).toHaveLength(15)
    expect(xi.some(p=>p.role==='WK')).toBe(true)
    expect(xi.filter(p=>p.role==='AR'||p.role==='BOWL').length).toBeGreaterThanOrEqual(5)
    for(const p of subs)expect([...xi,p].filter(p=>p.isOverseas).length).toBeLessThanOrEqual(4)
    expect([...xi,...subs].every(p=>squad.includes(p))).toBe(true)
  }
})

it.each(['3x','4x','5x'] as const)('scales reviews, opening and reset timers at %s',speed=>{
  const a=new Auction(players,teams)
  const r=parseInt(speed)
  a.start();a.advance();a.setSpeed(speed)
  expect(a.snapshot().remainingMs).toBeCloseTo(10000/r)
  a.skipPreview()
  expect(a.snapshot().remainingMs).toBeCloseTo(20000/r)
  a.bid('DC',200)
  expect(a.snapshot().remainingMs).toBeCloseTo(10000/r)
  a.tick(Math.ceil(14000/r)+1)
  expect(a.snapshot().phase).toBe('SOLD')
})
