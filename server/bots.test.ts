import { expect, it } from 'vitest'
import { Auction } from './auction'
import { BotDesk, roles, valuation } from './bots'
import { players,teams } from '../shared/index'

function lot() {
  const a = new Auction(players,teams)
  a.start()
  a.advance()
  if(a.previewing)a.skipPreview()
  return a.snapshot()
}

it('prices experienced capped players above prospects and bounds upside',()=>{
  const star = {...players[0],t20Caps:100}
  const prospect = {...star,capStatus:'Uncapped' as const,t20Caps:null,reservePriceLakh:30}
  expect(valuation(star,.8,.8)).toBeGreaterThan(800)
  expect(valuation(star,1,1)).toBeLessThanOrEqual(1500)
  expect(valuation(prospect,1,1)).toBeLessThanOrEqual(300)
  expect(valuation(prospect,.1,.4)).toBeLessThan(100)
})

it('uses retained keepers when scouting',()=>{
  const desk=new BotDesk(()=>.25)
  const g=lot()
  const keeper=players.find(p=>p.specialism==='WICKETKEEPER')!
  expect(roles(keeper)).toContain('keeper')
  expect(desk.neededRoles('CSK')).not.toContain('wicketkeeper')
  expect(desk.plan({...g,player:keeper},['CSK'])).toBeUndefined()
})

it('skips full, overseas-blocked and reserve-constrained teams and never bids against itself',()=>{
  const desk = new BotDesk(()=>.25)
  const g = lot()
  const t = g.teams[0]
  for (const patch of [{slots:0},{overseasSlots:0},{maxAllowedBid:199}]) {
    expect(desk.plan({...g,teams:[{...t,...patch}]},['LSG'])).toBeUndefined()
  }
  expect(desk.plan({...g,leader:{team:'LSG',amountLakh:200}},['LSG'])).toBeUndefined()
  expect(desk.plan({...g,paused:true},['LSG'])).toBeUndefined()
})

it('keeps a stable ceiling, protects the opening purse and stops above the limit',()=>{
  const desk = new BotDesk(()=>.25)
  const g = lot()
  const plan = desk.plan(g,['RCB'])!
  expect(plan.ceiling).toBeLessThan(g.teams.find(t=>t.code==='RCB')!.purseLakh)
  expect(desk.plan({...g,nextBidLakh:plan.ceiling},['RCB'])?.ceiling).toBe(plan.ceiling)
  expect(desk.plan({...g,nextBidLakh:plan.ceiling+1},['RCB'])).toBeUndefined()
})

it('varies reaction speed and can deliberately wait until the last seconds',()=>{
  const g = lot()
  const regular = new BotDesk(()=>.25).plan(g,['MI'])!
  const late = new BotDesk(()=>.01).plan(g,['MI'])!
  expect(regular.delayMs).toBeGreaterThanOrEqual(800)
  expect(regular.delayMs).toBeLessThanOrEqual(4000)
  expect(late.delayMs).toBeGreaterThan(18000)
  expect(late.delayMs).toBeLessThan(g.remainingMs)
})
