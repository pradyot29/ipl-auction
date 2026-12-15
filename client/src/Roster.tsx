import {useEffect,useRef} from 'react'
import type {State} from '../../shared/protocol'
import photos from '../../shared/data/player-photos.json'
import {gaps,type Entry} from '../../shared/squads'
import {money} from './format'
import './roster.css'

type Game=State['game']
type Team=Game['teams'][number]
const groups=['Wicketkeepers','Batters','All-rounders','Pace bowlers','Spinners','Other bowlers']
function group(p:Entry){
  if(p.role==='BOWL')return p.bowlingType==='PACE'?3:p.bowlingType==='SPIN'?4:5
  return ['WK','BAT','AR'].indexOf(p.role)
}
function Row({p,fresh}:{p:Entry;fresh:boolean}){
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(fresh)ref.current?.scrollIntoView({block:'nearest'})},[fresh])
  const key=p.name.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-')
  const bought=p.source==='auction'
  return <div ref={ref} className={'roster-row'+(fresh?' arrival':'')}>
    {Object.hasOwn(photos,key)?<img alt="" src={'/players/'+key+'.jpg'}/>:<b>{p.name.split(' ').map(n=>n[0]).slice(0,2)}</b>}
    <span>{p.name} {p.isOverseas&&<i>OS</i>}<em className={bought?'added':''}>{bought?'NEW':p.traded?'Traded':'Retained'}</em></span>
    <span>{money(p.priceLakh)}</span>
  </div>
}
export function Roster({t,g}:{t:Team;g:Game}){
  const needs=gaps(t.squad)
  const missing=[needs.keeper&&'WK backup',needs.pace&&'pace',needs.spin&&'spinner',needs.finisher&&'all-rounder'].filter(Boolean)
  const spent=(source:Entry['source'])=>money(t.squad.reduce((n,p)=>n+(p.source===source?p.priceLakh:0),0))
  const price=g.leader?.team===t.code?g.leader.amountLakh:g.nextBidLakh
  const os=t.overseasPlayers+Number(!!g.player?.isOverseas)
  return <div className="roster">
    <div className="ledger">
      <strong>{t.players}/25 players · {t.overseasPlayers}/8 overseas · {t.slots} slots</strong>
      <div>Retained {spent('retained')} · Auction {spent('auction')}</div>
      <div>Purse {money(t.purseLakh)} · Max {money(t.maxAllowedBid)}</div>
      <div>Needs · {t.slots?missing.join(', ')||'Balanced':'Squad full'}</div>
      {g.phase==='LOT_ACTIVE'&&price&&t.slots>0&&os<=8&&price<=t.maxAllowedBid&&<div className="forecast">If you win at {money(price)} · {t.players+1}/25 · OS {os}/8 · {money(t.purseLakh-price)} left</div>}
    </div>
    <div className="roll">{groups.map((label,i)=>{
      const rows=t.squad.filter(p=>group(p)===i)
      return rows.length?<div key={label}><h4>{label} · {rows.length}</h4>{rows.map(p=><Row key={p.name} p={p} fresh={g.phase==='SOLD'&&p.listNo!==undefined&&p.listNo===g.player?.listNo}/>)}</div>:null
    })}</div>
  </div>
}
