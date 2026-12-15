import {useEffect,useState} from 'react'
import {fullName,slug,type Photo,type Stats,type Line} from '../../shared/playerData'
import type {Player} from '../../shared/types'
import type {Intent,State} from '../../shared/protocol'
import manifest from '../../shared/data/player-photos.json'
import stats from '../../shared/data/player-stats.json'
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
const batting=['matches','runs','average','strikeRate'] as const
const bowling=['matches','wickets','economy','bowlingAverage'] as const
const labels={matches:'Matches',runs:'Runs',average:'Avg',strikeRate:'Strike rate',wickets:'Wickets',economy:'Economy',bowlingAverage:'Avg'}
export function Review({p}:{p:Player}){
  const data=(stats as unknown as Record<string,Stats>)[slug(p)]
  const rows=p.specialism==='ALL-ROUNDER'?[batting,bowling]:[p.specialism==='BOWLER'?bowling:batting]
  const sources:[string,Line|undefined][]=[['T20 career',data?.t20],['Recorded T20s',data?.recordedT20],['IPL career',data?.ipl]]
  // Keep all metrics on the same match sample, preferring a complete T20 row.
  const fields=rows.flat()
  const score=(line?:Line)=>fields.filter(k=>line?.[k]!=null).length
  const [title,line]=sources.reduce((a,b)=>score(b[1])>score(a[1])?b:a)
  return <section className="lot-stats">
    {rows.map(keys=><div key={keys[1]}>
      <h4>{line?title:'Stats unavailable'} · {keys===bowling?'Bowling':'Batting'}</h4>
      <div className="numbers">{keys.map(k=><span key={k}>{labels[k]}<b>{line?.[k]??'—'}</b></span>)}</div>
    </div>)}
  </section>
}
