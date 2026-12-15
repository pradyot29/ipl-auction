import {useEffect,useState} from 'react'
import {fullName,slug,type Photo,type Stats,type Line} from '../../shared/playerData'
import type {Player} from '../../shared/types'
import type {Intent,State} from '../../shared/protocol'
import manifest from '../../shared/data/player-photos.json'
import stats from '../../shared/data/player-stats.json'
import {money} from './format'
import './review.css'

const country:Record<string,[string,string,string]>={
  India:['#ff892d','#148554','🇮🇳'],Australia:['#146749','#e9ad20','🇦🇺'],
  'New Zealand':['#030919','#3158b6','🇳🇿'],England:['#b11332','#496699','🏴󠁧󠁢󠁥󠁮󠁧󠁿'],
  'West Indies':['#801732','#e5b534','🏏'],'South Africa':['#056440','#d8a514','🇿🇦'],
  USA:['#183876','#bd2936','🇺🇸'],Afghanistan:['#163f92','#bf3625','🇦🇫'],
  'Sri Lanka':['#163ab9','#da9c32','🇱🇰'],Zimbabwe:['#c02629','#1e783b','🇿🇼']
}
const role={BATTER:'🏏',BOWLER:'🔴',WICKETKEEPER:'🧤','ALL-ROUNDER':'⚡'}
export const photoFor=(p:Player)=>(manifest as Record<string,Photo>)[slug(p)]
export const photoPath=(p:Player)=>'/players/'+slug(p)+'.jpg'
export function Portrait({p}:{p:Player}){
  const [broken,setBroken]=useState(false)
  const [a,b,flag]=country[p.country]??['#485790','#203458','🏏']
  return <div className={'headshot '+(p.reservePriceLakh===200?'gold':p.reservePriceLakh>=100&&p.reservePriceLakh<=150?'silver':'')}
    style={{background:'linear-gradient(145deg,'+a+','+b+')'}}>
    {photoFor(p)&&!broken?<img src={photoPath(p)} onError={()=>setBroken(true)} alt={fullName(p)}/>:
      <><strong>{p.firstName[0]}{p.surname[0]}</strong><span>{flag} {role[p.specialism]}</span></>}
  </div>
}
export function Credits({p}:{p:Player}){
  const ph=photoFor(p)
  return ph?<details className="credit"><summary>Photo · {ph.credit.slice(0,42)}</summary>
    {ph.credit} · {ph.license} · Resized for display <span>{ph.source}</span>{ph.licenseUrl&&<span>{ph.licenseUrl}</span>}</details>:null
}
export function PreviewSettings({s,send}:{s:State;send:(intent:Intent)=>void}){
  return <details className="settings"><summary>Review settings</summary>
    <form key={JSON.stringify(s.game.preview)} onSubmit={e=>{
      e.preventDefault()
      const f=new FormData(e.currentTarget)
      send({type:'settings',preview:{capped:Number(f.get('capped')),uncapped:Number(f.get('uncapped')),fast:Number(f.get('fast'))}})
      e.currentTarget.closest('details')!.open=false
    }}>
      {(['capped','uncapped','fast'] as const).map(key=><label key={key}>{key} (s)
        <input type="number" name={key} min={1} max={120} required defaultValue={s.game.preview[key]}/></label>)}
      <button className="primary">Save</button>
    </form></details>
}
export function Countdown({s,offset}:{s:State;offset:number}){
  const [now,set]=useState(Date.now)
  useEffect(()=>{const id=setInterval(()=>set(Date.now()),150);return()=>clearInterval(id)},[])
  return s.game.paused?'Preview paused':'Preview: bidding opens in '+Math.max(0,Math.ceil(((s.endsAt??now)-now-offset)/1000))+'s'
}
const numeric=(v?:number|null)=>v??'—'
function Row({label,data}:{label:string;data?:Line}){
  return <tr><th>{label}</th>{[data?.matches,data?.runs,data?.average,data?.strikeRate,data?.wickets,data?.economy,data?.bowlingAverage].map((n,i)=><td key={i}>{numeric(n)}</td>)}</tr>
}
function formColor(entry:string){
  const n=parseInt(entry)
  const [good,mid]=entry.includes('/')?[2,1]:[40,20]
  return n>=good?'good':n>=mid?'mid':'poor'
}
function Basic({data,p}:{data:Stats|undefined;p:Player}){
  const t=data?.t20??data?.recordedT20
  const lines:[string,Line|undefined][]=[[data?.t20?'T20 career':'Recorded T20s',t],['IPL career',data?.ipl]]
  const caps=[['Test',p.testCaps],['ODI',p.odiCaps],['T20I',p.t20Caps]].filter(([,v])=>v!==null)
  return <div className="basic">
    {lines.map(([label,line])=>line&&line.matches?<div key={label}><strong>{label}</strong>
      <span>{[line.matches+' matches',line.runs!=null&&line.runs+' runs',line.wickets!=null&&line.wickets+' wickets'].filter(Boolean).join(' · ')}</span></div>:null)}
    {!!caps.length&&<div><strong>Caps</strong><span>{caps.map(([format,n])=>format+' '+n).join(' · ')}</span></div>}
    {p.stateAssoc&&<div><strong>Association</strong><span>{p.stateAssoc}</span></div>}
  </div>
}
export function Review({s,p,name}:{s:State;p:Player;name:string}){
  const data=(stats as unknown as Record<string,Stats>)[slug(p)]
  const mine=s.game.teams.find(t=>t.code===s.members.find(m=>m.name===name)?.team)
  const season=data?.season2026
  const matches=season?.matches??p.ipl2026Matches
  return <section className="review">
    <div className="review-title"><h3>Stats review</h3><small>{data?.confidence==='full'?'CAREER & FORM':'Limited data'}</small></div>
    {data?.confidence!=='full'?<Basic data={data} p={p}/>:<>
    <table><thead><tr>{['Career','Mat','Runs','Avg','SR','Wkts','Econ','Bowl avg'].map(k=><th key={k}>{k}</th>)}</tr></thead>
      <tbody><Row label="T20" data={data?.t20}/>{data?.recordedT20&&<Row label="T20*" data={data.recordedT20}/>}<Row label="IPL" data={data?.ipl}/></tbody></table>
    {data?.recordedT20&&<p>* Cricsheet matches only. Career coverage may differ.</p>}
    <div className="formline"><small>RECENT FORM</small>
      {data?.recent?.length?data.recent.map((v,i)=><span className={formColor(v)} key={i}>{v}</span>):<p>No verified recent innings</p>}</div>
    {data?.formScope&&<p>{data.formScope} · latest first</p>}
    </>}
    {(matches!=null||p.ipl2026Team)&&<p><strong>IPL 2026</strong> · {[p.ipl2026Team,matches!=null&&matches+' matches',
      season?.runs!=null&&season.runs+' runs',season?.wickets!=null&&season.wickets+' wickets'].filter(Boolean).join(' · ')}</p>}
    {mine&&<div className="fit"><strong>{mine.code} · Your team fit</strong>
      <p>{!mine.slots?'Squad full':p.isOverseas&&!mine.overseasSlots?'Overseas limit reached':mine.maxAllowedBid<p.reservePriceLakh?'Base above your budget':
        s.needs[mine.code].length?'Needs '+s.needs[mine.code].join(', '):'Core roles covered'} · {mine.overseasPlayers}/8 overseas · Max bid {money(mine.maxAllowedBid)}</p></div>}
    {data?.source.length>0&&<details className="credit"><summary>Stats sources · {data.fetchedAt.slice(0,10)}</summary>{data.source.map(src=><span key={src}>{src}</span>)}</details>}
  </section>
}
