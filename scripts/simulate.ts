import assert from 'node:assert/strict'
import { players, teams, codes } from '../shared/index'
import { Auction } from '../server/auction'
import { BotDesk } from '../server/bots'

const runs = 20
let seed = 2027
function random() {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const sales: { run:number; team:string; set:string; name:string; price:number }[] = []
const results = []
let late = 0
for (let run=1;run<=runs;run++) {
  const auction = new Auction(players,teams)
  const desk = new BotDesk(random)
  auction.setSpeed('fast')
  auction.start()
  const sold = new Set<number>()
  const seen = new Set<number>()
  while (true) {
    auction.advance()
    let g = auction.snapshot()
    if (g.phase === 'COMPLETE') break
    if (g.phase === 'BREAK') continue
    if(g.phase==='PREVIEW'){auction.tick(g.remainingMs);g=auction.snapshot()}
    if (g.round === 'main') seen.add(g.player!.listNo)
    while (g.phase === 'LOT_ACTIVE') {
      const plan = desk.plan(g,codes)
      if (plan) {
        assert(plan.price <= plan.ceiling && plan.team !== g.leader?.team)
        if (plan.late) late++
        auction.tick(plan.delayMs)
        auction.bid(plan.team,plan.price)
      } else auction.tick(g.remainingMs + 2000)
      g = auction.snapshot()
    }
    desk.settle(g)
    if (g.phase === 'SOLD') {
      const p = g.player!
      assert(!sold.has(p.listNo))
      sold.add(p.listNo)
      sales.push({run,team:g.leader!.team,set:p.setCode,name:p.firstName+' '+p.surname,price:g.leader!.amountLakh})
    }
  }
  assert.equal(seen.size,players.length)
  for (const t of auction.snapshot().teams) {
    const initial = teams.find(x=>x.code===t.code)!
    const buys = sales.filter(x=>x.run===run && x.team===t.code)
    assert(t.players>=18 && t.players<=25 && t.overseasPlayers<=8 && t.purseLakh>=0)
    assert.equal(t.players,initial.players+buys.length)
    assert.equal(t.purseLakh,initial.purseLakh-buys.reduce((sum,b)=>sum+b.price,0))
    results.push({run,...t})
  }
}
const avg = (a:number[]) => (a.reduce((x,y)=>x+y,0)/a.length).toFixed(1)
console.log(runs,'auctions |',results.length,'legal squads |',sales.length,'sales |',late,'late bids')
const spent = sales.reduce((sum,s)=>sum+s.price,0)
const purse = teams.reduce((sum,t)=>sum+t.purseLakh,0)
console.log('Mean spend (crore)',(spent/runs/100).toFixed(2),'of',purse/100,
  '('+(100*spent/runs/purse).toFixed(1)+'%)')
console.log('Set   Sales  Mean sold price (lakh)')
for (const set of new Set(players.map(p=>p.setCode))) {
  const prices = sales.filter(s=>s.set===set).map(s=>s.price)
  console.log(set.padEnd(6),String(prices.length).padStart(4),prices.length?avg(prices):'-')
}
console.log('Top 10 purchases (lakh), including repeats across runs')
for(const b of sales.sort((a,b)=>b.price-a.price).slice(0,10))
  console.log('#'+b.run,b.team,b.name,b.price)
console.log('Team  Mean left (lakh)  Mean squad  Range  Mean overseas')
for(const code of codes) {
  const rows = results.filter(r=>r.code===code)
  const sizes = rows.map(t=>t.players)
  console.log(code.padEnd(5),avg(rows.map(t=>t.purseLakh)),avg(sizes),Math.min(...sizes)+'-'+Math.max(...sizes),avg(rows.map(t=>t.overseasPlayers)))
}
if(process.argv.includes('--details')) {
  console.log('Run Team Left(lakh) Squad Overseas')
  for(const t of results) console.log(t.run,t.code,t.purseLakh,t.players,t.overseasPlayers)
}
