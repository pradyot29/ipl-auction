import {lineup,position} from '../../shared/lineup'
import type {State} from '../../shared/protocol'
import pool from '../../shared/data/players.json'

import {money} from './format'

const roles=['BATTER','WICKETKEEPER','ALL-ROUNDER','BOWLER'] as const
const colors=['#8cc2ff','#ffd279','#c39aff','#8ce9bd']
const labels=['Bat','WK','AR','Bowl']
const target=[.25,.1,.25,.4]
export function balance(counts:number[]){
  const total=counts.reduce((a,b)=>a+b,0)
  if(!total)return 0
  return Math.round(100*counts.reduce((sum,n,i)=>sum+Math.min(n/total,target[i]),0))
}
export function rankings(s:State){
  return s.game.teams.map(t=>{
    const buys=s.sales.filter(b=>b.team===t.code).map(b=>{
      const p=pool[b.listNo-1]
      return {name:p.firstName+' '+p.surname,role:p.specialism,price:b.amountLakh,
        premium:b.amountLakh/p.reservePriceLakh-1}
    })
    const original=Object.fromEntries(roles.map((role,i)=>[role,t.squad.filter(p=>p.source==='retained'&&p.role===['BAT','WK','AR','BOWL'][i]).map(p=>p.name)])) as Record<typeof roles[number],string[]>
    const counts=roles.map(role=>original[role].length+buys.filter(b=>b.role===role).length)
    const ranked=[...buys].sort((a,b)=>a.premium-b.premium)
    const owner=s.members.find(m=>m.team===t.code)
    return {t,counts,buys,original,owner:owner&&!owner.bot?owner.name:'Bot',score:balance(counts),
      spent:buys.reduce((sum,b)=>sum+b.price,0),top:[...buys].sort((a,b)=>b.price-a.price)[0],
      best:ranked[0],worst:ranked.length>1&&ranked[0].premium!==ranked.at(-1)?.premium?ranked.at(-1):undefined}
  }).sort((a,b)=>Number(b.t.players>=18)-Number(a.t.players>=18)||b.score-a.score)
}
type Row=ReturnType<typeof rankings>[number]
function Selection({team}:{team:Row['t']}){
  const {xi,subs}=lineup(team.squad)
  return <div className="selection">
    {([['Suggested playing XI',xi],['Impact options',subs]] as const).map(([title,list])=>
      <div key={title}><h4>{title}</h4>
        {list.map((p,i)=><div className="pick-row" key={p.name}>
          <span>{i+1}</span><strong>{p.name} {p.isOverseas&&<small>OS</small>}</strong><span>{position(p)}</span>
        </div>)}
      </div>)}
  </div>
}
function exportSquad(row:Row){
  const canvas=document.createElement('canvas')
  canvas.width=1080
  canvas.height=1120+row.t.players*48
  const ctx=canvas.getContext('2d')!
  const {t,owner,score,spent,buys,original}=row
  ctx.fillStyle='#081429'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle=t.primaryColor
  ctx.fillRect(0,0,1080,22)
  function draw(str:string,x:number,y:number,size=26,color='#eff5ff',width=940){
    ctx.fillStyle=color
    ctx.font='bold '+size+'px Arial'
    ctx.fillText(str,x,y,width)
  }
  draw('IPL AUCTION     /     2027      •      '+owner,60,81,28,'#bafd66')
  draw(t.name,60,159,58)
  draw(t.players+'/25 players     '+t.overseasPlayers+'/8 overseas     Balance '+score+'/100',60,220,30)
  draw('Spent '+money(spent)+'      Remaining '+money(t.purseLakh),60,277,32,'#bafd66')
  let x=60
  row.counts.forEach((n,i)=>{
    const w=960*n/t.players
    ctx.fillStyle=colors[i];ctx.fillRect(x,310,w,14);x+=w
  })
  let y=370
  roles.forEach((role,i)=>{
    const names=[...buys.filter(b=>b.role===role).map(b=>({name:b.name,price:money(b.price)})),
      ...original[role].map(name=>({name,price:'Retained'}))]
    for(const player of names){
      draw(player.name,60,y,26,'white',530)
      draw(labels[i],620,y,24,colors[i])
      draw(player.price,810,y,24)
      y+=48
    }
  })
  draw('Auction spend only    /    Estimated primary roles',60,y+35,23,'#98acc9')
  const {xi,subs}=lineup(t.squad)
  for(const [title,list,x] of [['SUGGESTED PLAYING XI',xi,60],['IMPACT OPTIONS',subs,570]] as const){
    draw(title,x,y+105,27,'#bafd66')
    list.forEach((p,i)=>draw((i+1)+'. '+p.name+' · '+position(p)+(p.isOverseas?' · OS':''),x,y+155+i*43,24,'#eff5ff',455))
  }
  const link=document.createElement('a')
  link.href=canvas.toDataURL('image/png')
  link.download='IPL-2027-'+t.code+'.png'
  link.click()
}
function Buy({buy}:{buy?:Row['best']}){
  return buy?<>{buy.name} · {money(buy.price)} (+{Math.round(buy.premium*100)}%)</>:<>—</>
}
export default function Results({s}:{s:State}){
  const rows=rankings(s)
  const done=s.game.phase==='COMPLETE'
  const leaders=rows.filter(r=>r.t.players>=18&&r.score===rows[0].score)
  const high=Math.max(0,...s.sales.map(b=>b.amountLakh))
  const mvps=rows.flatMap(r=>r.buys.filter(b=>b.price===high).map(b=>b.name+' ('+r.t.code+')'))
  return <section className="results">
    <div className="result-head">
      <div><small>{done?'FINAL RESULTS':'LIVE STANDINGS'}</small>
        <h2>{money(rows.reduce((a,r)=>a+r.spent,0))} spent</h2><p>{s.sales.length} players bought · Auction spend only</p></div>
      {done&&<><div><small>AUCTION MVP</small><h3>{mvps.join(', ')||'No purchases'}</h3>{high>0&&money(high)}</div>
        <div><small>BEST SQUAD</small><h3>{leaders.map(r=>r.t.code).join(' · ')||'No eligible teams'}</h3>{leaders.length>0&&leaders[0].score+'/100'}</div></>}
    </div>
    <p>Balance measures how closely estimated roles match 25% batters, 10% keepers, 25% all-rounders and 40% bowlers. Teams need 18 players to qualify.</p>
    {done&&<p>Best and worst buys compare the lowest and highest percentage premiums over base price. Equal premiums have no worst buy.</p>}
    {done&&<p>Suggested teams balance batting, keeping, pace and spin using prices as a guide. OS means overseas. Choose one of the four impact options.</p>}
    <div className="results-grid">{rows.map(r=><article key={r.t.code} style={{borderTop:'4px solid '+r.t.primaryColor}}>
      <div className="between"><h3>{r.t.code} · {r.owner}</h3><small>{r.score}/100</small></div>
      <p>{r.t.players}/25 players · {r.t.overseasPlayers}/8 overseas</p>
      <div className="between"><strong>{money(r.spent)} spent</strong><span>{money(r.t.purseLakh)} left</span></div>
      <div className="mix">{r.counts.map((n,i)=><div key={i} style={{flex:n,background:colors[i]}}/>)}</div>
      <div className="between">{r.counts.map((n,i)=><span key={i} style={{color:colors[i]}}>{labels[i]} {n}</span>)}</div>
      <p>Top price · {r.top?r.top.name+' · '+money(r.top.price):'No purchases'}</p>
      {done&&<><p>Best buy · <Buy buy={r.best}/></p><p>Worst buy · <Buy buy={r.worst}/></p></>}
      {done&&<Selection team={r.t}/>}
      <details><summary>View squad ({r.t.players})</summary>
        {roles.map(role=><div key={role}><small>{role}</small><p>{r.original[role].join(', ')}</p>
          {r.buys.filter(b=>b.role===role).map(b=><div key={b.name}>{b.name} · {money(b.price)}</div>)}</div>)}
      </details>
      {done&&<button onClick={()=>exportSquad(r)}>Download {r.t.code} squad PNG</button>}
    </article>)}</div>
    {done&&<a href="/">Return to lobby →</a>}
  </section>
}
