import {rates,isSpeed} from '../../shared/speed'
import {Roster} from './Roster'
import {players} from '../../shared/index'
import {Live,stars} from './Live'
import Results from './Results'
import './live.css'
import {Portrait,Credits,Countdown,PreviewSettings,Review,photoFor,photoPath} from './Review'
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { AF, AU, GB_ENG, IN, LK, NZ, US, ZA, ZW } from 'country-flag-icons/react/3x2'
import { emojis, type Intent, type State } from '../../shared/protocol'
import pool from '../../shared/data/players.json'
import type { TeamCode, Player } from '../../shared/types'
import { money, setName } from './format'
import './game.css'

const Hall = lazy(()=>import('./Hall'))
const flags:Record<string,typeof IN> = {Afghanistan:AF,Australia:AU,England:GB_ENG,India:IN,'Sri Lanka':LK,'New Zealand':NZ,USA:US,'South Africa':ZA,Zimbabwe:ZW}
type Props = {s:State;name:string;offset:number;connected:boolean;send:(a:Intent)=>void}
type Franchise = State['game']['teams'][number]

class SceneGuard extends Component<{children:ReactNode;fallback:()=>void}> {
  state = {failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.fallback()}
  render(){return this.state.failed ? null : this.props.children}
}

function Timer({s,offset}:Pick<Props,'s'|'offset'>){
  const [now,setNow] = useState(Date.now)
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),80);return ()=>clearInterval(id)},[])
  const g=s.game
  const ms=s.endsAt===null?g.remainingMs:Math.max(0,s.endsAt-now-offset)
  const duration=g.phase==='PREVIEW'?g.previewMs:(g.phase==='BREAK'?5000:g.phase!=='LOT_ACTIVE'?2500:g.call?2000:g.leader?10000:20000)/rates[g.speed]
  return <div className="timer" style={{color:ms<4000?'#ff9972':'#bafd66'}}>
    <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" stroke="#33405c"/>
    <circle cx="24" cy="24" r="21" stroke="currentColor" pathLength="100" strokeDasharray="100" strokeDashoffset={100-100*Math.min(1,ms/duration)}/></svg>
    {g.paused?'Ⅱ':Math.ceil(ms/1000)+'s'}
  </div>
}

function Badge({t}:{t:Franchise}){
  return <span className="shield" style={{background:'linear-gradient(135deg,'+t.primaryColor+' 70%,'+t.secondaryColor+' 71%)'}}>{t.code}</span>
}
function Squad({s,t,close,send,name}:Pick<Props,'s'|'send'|'name'> & {t:Franchise;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])

  const owner=s.members.find(m=>m.team===t.code)
  return <dialog className="squad-sheet" ref={dialog} onClose={close}>
    <button className="float-right" onClick={close}>Close</button>
    <Badge t={t}/><h3>{t.name}</h3>
    <Roster t={t} g={s.game}/>
    {name===s.host&&owner&&!owner.online&&!owner.bot&&s.game.phase!=='COMPLETE'&&
      <button onClick={()=>confirm('Permanently assign '+t.code+' to a bot?')&&send({type:'replace',team:t.code})}>Replace offline player with bot</button>}
  </dialog>
}

function mobileDevice(){
  return matchMedia('(max-width: 760px), (pointer: coarse)').matches ||
    /Android|iPhone|iPad/i.test(navigator.userAgent)
}

export default function Game({s,name,connected,send,offset}:Props){
  const [mobile]=useState(mobileDevice)
  // On mobile, a manual switch to 2D applies only until the next launch.
  const [low,setLow]=useState(()=>{
    if(mobile)return false
    const pref=localStorage.getItem('ipl-low')
    return pref===null?matchMedia('(prefers-reduced-motion: reduce)').matches:pref==='true'
  })
  const [lite,setLite]=useState(mobile)
  const [selected,select]=useState<TeamCode>()
  const [failed,fail]=useState(false)
  const g=s.game
  const p=g.player
  const preview=g.phase==='PREVIEW'
  const next=g.upcoming.join(',')
  useEffect(()=>{
    const preload=next.split(',').map(n=>pool[Number(n)-1] as Player).filter(q=>q&&photoFor(q)).map(q=>{
      const img=new Image()
      img.src=photoPath(q)
      return img
    })
    return ()=>{preload.length=0}
  },[next])
  const done=g.phase==='COMPLETE'
  const mine=g.teams.find(t=>t.code===s.members.find(m=>m.name===name)?.team)
  const active=g.teams.find(t=>t.code===selected)
  const lead=g.teams.find(t=>t.code===g.leader?.team)
  const price=g.nextBidLakh
  const Flag=p&&flags[p.country]
  const status=g.paused?'Paused':preview?'Stats review':g.phase==='BREAK'?'Up next':g.phase==='SOLD'?'SOLD to '+lead?.code:
    g.phase==='UNSOLD'?'UNSOLD':g.call==='GOING_ONCE'?'Going once…':g.call?'Going twice…':'Open bidding'
  const reason=!connected?'Reconnecting':g.paused?'Auction paused':!price?status:!mine?'No franchise':
    lead===mine?'You’re already leading':!mine.slots?'Squad full':p?.isOverseas&&!mine.overseasSlots?'Overseas limit reached':
    price>mine.purseLakh?'Not enough purse':price>mine.maxAllowedBid?'Minimum squad reserve':''
  const [standings,showStandings]=useState(false)
  const starred=p&&stars(s.code,name).includes(p.listNo)
  const bid=()=>{
    if(!reason&&price&&p)send({type:'place_bid',amountLakh:price,listNo:p.listNo,round:g.round})
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.code!=='Space'||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.defaultPrevented||document.hidden||
        document.querySelector('dialog[open]')||!(e.target instanceof HTMLElement)||
        e.target.closest('input,textarea,select,summary,[contenteditable=true],a,button:not(.offer)'))return
      if(!price)return
      e.preventDefault()
      if(!e.repeat)bid()
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  const sold=g.phase==='SOLD'
  const stamp=sold||g.phase==='UNSOLD'
  const fallback=()=>{fail(true);setLow(true)}
  useEffect(()=>{
    if(low)return
    const probe=document.createElement('canvas').getContext('webgl2')
    if(!probe) fallback()
    else probe.getExtension('WEBGL_lose_context')?.loseContext()
  },[low])
  return <>
    <header className="scorebar">
      <div className="brand">IPL <em>AUCTION</em><p>ROOM {s.code}</p></div>
      <div className="settitle">{p?<><small>{g.round==='accelerated'?'ACCELERATED · ':''}LOT {players.findIndex(q=>q.listNo===p.listNo)+1} / {players.length} · {rates[g.speed]}×</small>
        <h3>Set {p.setNo} – {setName(p.setCode)} ({p.setCode})</h3></>:<h3>Auction complete</h3>}</div>
      <div className="graphics">
        {!low&&<label><input type="checkbox" checked={lite} onChange={e=>setLite(e.target.checked)}/>3D Lite</label>}
        <label><input type="checkbox" checked={low} onChange={e=>{setLow(e.target.checked);fail(false);if(!mobile)localStorage.setItem('ipl-low',String(e.target.checked))}}/>Low graphics</label>
      </div>
      {!done&&<Timer s={s} offset={offset}/>}
    </header>
    {!done&&<Live s={s} offset={offset}/>}
    {mine&&!done&&<>
      <aside className="my-roster"><h3>My Squad · {mine.code}</h3><Roster t={mine} g={g}/></aside>
      <button className="mini-roster" onClick={()=>select(mine.code)}><strong>My Squad ↑</strong> · Players {mine.players}/25 · Overseas {mine.overseasPlayers}/8<br/>Purse {money(mine.purseLakh)} · Max bid {money(mine.maxAllowedBid)}</button>
    </>}
    {failed&&<p>Switched to low graphics to keep bidding responsive.</p>}
    {p?<div className={'broadcast '+(preview?'reviewing ':'')+(low?'flat':'')}>
      {g.phase==='BREAK'&&<section className="intro"><small>IPL AUCTION / NEXT UP</small><h2>{g.round==='accelerated'?'Accelerated round':'Set '+p.setNo+' · '+setName(p.setCode)}</h2><p>{g.round==='accelerated'?'One final chance to bid':pool.filter(q=>q.setNo===p.setNo).length+' players · '+p.setCode}</p></section>}
      <section className="theatre">
        {low&&<div className="flat-seats">{g.teams.map(t=><button key={t.code} className={lead===t?'lit':''}
          onClick={()=>select(t.code)}><Badge t={t}/></button>)}</div>}
        {!low&&<div className="viewport">
          <SceneGuard fallback={fallback}><Suspense fallback={<div className="loading">Opening auction hall…</div>}><Hall key={String(lite)} lite={lite} g={g} fallback={fallback} reduce={()=>{if(!lite)setLite(true);else if(!mobile)fallback()}}/></Suspense></SceneGuard>
          <span className="live">{g.paused?'Ⅱ PAUSED':'● LIVE'} &nbsp; / &nbsp; AUCTION HALL</span>
        </div>}
        {!stamp&&<div className="call">{status}</div>}
        {stamp&&<div key={p.listNo} className="stamp" style={{background:sold?lead?.primaryColor:'#6e2236',borderColor:sold?lead?.secondaryColor:'#ff9a97'}}>{sold?'SOLD to '+lead?.code:'UNSOLD'}</div>}
      </section>
      <section className={starred?"athlete starred":"athlete"} key={g.round+p.listNo}>
        {starred&&<strong className="watch">★ ON YOUR SHORTLIST</strong>}
        <div className="identity">
          <Portrait p={p}/>
          <div><small>{p.specialism} · {p.capStatus.toUpperCase()}</small>
          <h2>{p.firstName} {p.surname}</h2>
          <p>{Flag?<Flag className="flag"/>:'🏏 '}{p.country} · Age {p.age}</p></div>
        </div>
        <Credits p={p}/>
        {preview&&<div className="reviewbase">{setName(p.setCode)} · Base {money(p.reservePriceLakh)}</div>}
        <Review p={p}/>
        <section className="set-queue">
          <h4>Up next · {p.setCode} · {g.remainingSet.length} left</h4>
          {g.remainingSet.length?<ol key={g.round+p.listNo}>{g.remainingSet.map((id,i)=>{
            const q=pool[id-1]
            return <li key={id}>{i+1}. {q.firstName} {q.surname}</li>
          })}</ol>:<span>Last player in this set</span>}
        </section>
        {!preview&&<div className="prices"><div><p>Base price</p>{money(p.reservePriceLakh)}</div>
          <div><p>{sold?'Sold price':'Current bid'} {lead&&'· '+lead.code}</p><em>{g.leader?money(g.leader.amountLakh):'No bids'}</em></div></div>}
        <button className="primary offer" disabled={!!reason} aria-keyshortcuts="Space" onClick={bid}>
          {preview?<Countdown s={s} offset={offset}/>:price?'BID '+money(price):status}</button>
        <div className="limit">{reason&&price?<strong>{reason}</strong>:mine?.code} · Limit {money(mine?.maxAllowedBid??0)}{!reason&&<span className="hotkey"> · Space to bid</span>}</div>
      </section>
      {name===s.host&&<nav className="controls">
        <small>HOST</small>
        <button onClick={()=>send({type:g.paused?'resume':'pause'})}>{g.paused?'Resume':'Pause'}</button>
        {preview&&<button disabled={g.paused} className="primary" onClick={()=>send({type:'skip_preview'})}>Skip preview</button>}
        <button disabled={g.paused||(!price&&!preview)} onClick={()=>send({type:'skip'})}>Skip player</button>
        <button disabled={g.paused||(!price&&!preview&&g.phase!=='BREAK')} onClick={()=>{
          if(confirm('Skip the rest of '+p.setCode+'? Any leading bid wins. Skipped players will not return in the accelerated round.'))
            send({type:'skip_set',setNo:p.setNo,round:g.round})
        }}>Skip set</button>
        <button disabled={g.paused||g.omitUncapped} onClick={()=>confirm('Skip all remaining uncapped players, including retries? An active uncapped leader wins immediately. This cannot be undone.')&&send({type:'skip_uncapped'})}>{g.omitUncapped?'Uncapped skipped':'Skip all uncapped players'}</button>
        <PreviewSettings s={s} send={send}/>
        <label>Speed <select aria-label="Auction speed" value={g.speed} onChange={e=>{
          const speed=e.target.value
          if(isSpeed(speed))send({type:'speed',speed})
        }}>{Object.entries(rates).map(([id,n])=><option key={id} value={id}>{n}×</option>)}</select></label>
        <button onClick={()=>confirm('End the auction and settle the leading bid?')&&send({type:'end'})}>End auction</button>
      </nav>}
    </div>:null}
    {!done&&<button className="rank-toggle" aria-expanded={standings} onClick={()=>showStandings(!standings)}>{standings?'Hide standings':'Live standings'}</button>}
    {(standings||done)&&<Results s={s}/>}
    <div className="desk">
      <section className="standings"><h3>Franchises <span>Tap to view squad</span></h3>
        <div className="teamrow headings"><span>TEAM</span><span>PURSE</span><span>SQUAD</span><span>INT’L</span><span>SLOTS</span></div>
        {g.teams.map(t=>{
          const owner=s.members.find(m=>m.team===t.code)
          return <button className={'teamrow '+(mine===t?'myteam':'')} key={t.code} onClick={()=>select(t.code)}>
            <span><Badge t={t}/><span>{s.bots.includes(t.code)?'Bot':owner?.online?mine===t?'You':owner.name:'Offline'}</span></span>
            <span>{money(t.purseLakh)}</span><span>{t.players}/25</span><span>{t.overseasPlayers}/8</span><span>{t.slots} ›</span></button>
        })}
      </section>
      <section className="ticker"><h3>Live feed</h3>
        <div className="reacts">{emojis.map(emoji=><button key={emoji} onClick={()=>send({type:'react',emoji})}>{emoji}</button>)}</div>
        <div aria-live="polite" className="responses">{s.reactions.slice(0,3).map(r=><span key={r.name+r.at}>{r.emoji} {r.name}</span>)}</div>
        <div className="events">{[...s.recent].reverse().map((e,i)=><div key={g.eventCount-i}>
          <span>#{e.listNo} {pool[e.listNo-1].surname}</span>
          <strong>{'team' in e? (e.type==='SOLD'?'Sold · ':'')+e.team+' '+money(e.amountLakh):e.type.replace('_',' ')}</strong>
        </div>)}{!s.recent.length&&<p>Waiting for the first bid</p>}</div>
      </section>
    </div>
    {active&&<Squad s={s} t={active} name={name} send={send} close={()=>select(undefined)}/>}
  </>
}
