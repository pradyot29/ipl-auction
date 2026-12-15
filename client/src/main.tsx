import {Shortlist} from './Live'
import { createRoot } from 'react-dom/client'
import { Component, useEffect, useState, type ReactNode } from 'react'
import { cleanName } from '../../shared/protocol'
import { io, type Socket } from 'socket.io-client'
import { create } from 'zustand'
import type { Intent, Requests, State, Updates } from '../../shared/protocol'
import './style.css'
import {players as activePool} from '../../shared/index'
import Game from './Game'
import {PreviewSettings} from './Review'
import { money } from './format'

const socket: Socket<Updates, Requests> = io({ autoConnect:false })
const url = new URL(location.href)
const initial = url.searchParams.get('room')?.toUpperCase() ?? ''
const useRoom = create<{ state?:State; name:string; message:string; connected:boolean; offset:number }>(() =>
  ({ name:'', message:'', connected:false, offset:0 }))
const update = useRoom.setState
function saved(code:string) {
  try{
    const x=JSON.parse(sessionStorage.getItem('ipl:'+code)??'null')
    if(typeof x?.name==='string'&&typeof x.token==='string')return {name:x.name as string,token:x.token as string}
  }catch{ return null }
  return null
}
function send(a:Intent) {
  if (!socket.connected || (!useRoom.getState().connected && a.type!=='join')) return
  update({message:''})
  socket.timeout(5000).emit('intent', a, (err,reply) => {
    if (err) {
      if(a.type==='join'&&socket.connected&&!useRoom.getState().connected) socket.disconnect().connect()
      return update({message:'No response. Check your connection.'})
    }
    if ('error' in reply) {
      if (a.type === 'join') {
        sessionStorage.removeItem('ipl:'+a.code)
        update({ state:undefined,connected:true })
      }
      return update({message:reply.error})
    }
    if (a.type === 'create' || a.type === 'join') {
      const {name,code,token} = reply
      sessionStorage.setItem('ipl:'+code,JSON.stringify({name,token}))
      localStorage.setItem('ipl:'+code+':'+name.toLowerCase(),token)
      url.searchParams.set('room',code)
      history.replaceState(null,'',url)
      update({ name, message:'' })
    }
  })
}
function sync() {
  const sent = Date.now()
  if (socket.connected) socket.timeout(3000).emit('clock',(err,time)=>{
    if (!err) update({offset:time-(sent+Date.now())/2})
  })
}
socket.on('connect',()=>{
  sync()
  const code = url.searchParams.get('room')
  const session = code && saved(code)
  update({connected:!session,message:''})
  if (session) send({type:'join',code,...session})
})
socket.on('disconnect',()=>update({connected:false}))
// Some browsers keep an idle WebSocket open after the network disappears.
let offline=false
window.addEventListener('offline',()=>{
  if(!socket.active)return
  offline=true
  update({connected:false})
  socket.disconnect()
})
window.addEventListener('online',()=>{
  if(!offline)return
  offline=false
  socket.connect()
})
socket.on('state',state=>update({state,connected:true}))
socket.on('expired',()=>update({state:undefined,message:'Room expired after six hours.'}))
socket.on('displaced',()=>{
  socket.disconnect()
  update({state:undefined,message:'Session opened elsewhere. Reload to reconnect.'})
})
setInterval(sync,15000)
socket.connect()

function Entry() {
  const [join,setJoin] = useState(!!initial)
  const [name,setName] = useState('')
  const [code,setCode] = useState(initial)
  const [capacity,setCapacity] = useState(3)
  return <section className="entry">
    <div><small>2027 &nbsp; / &nbsp; LIVE AUCTION</small>
      <h1>Build your<br/><em>dream XI.</em></h1>
      <p>{activePool.length} players · 10 franchises · 39 sets</p></div>
    <form onSubmit={e=>{
      e.preventDefault()
      if (join) send({type:'join',code,name,token:localStorage.getItem('ipl:'+code+':'+cleanName(name).toLowerCase())??undefined})
      else send({type:'create',name,capacity})
    }}>
      <div className="flex gap-2">{['Create room','Join room'].map((label,i)=>
        <button type="button" key={label} className={join===!!i?'active':''} onClick={()=>setJoin(!!i)}>{label}</button>)}</div>
      <label>Display name<input required maxLength={24} value={name} placeholder="Your name" onChange={e=>setName(e.target.value)}/></label>
      {join?<label>Room code<input required minLength={5} maxLength={5} value={code} onChange={e=>setCode(e.target.value.trim().toUpperCase())}/></label>:
        <label>Human players, including you<select value={capacity} onChange={e=>setCapacity(+e.target.value)}>
          {Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i+1} human · {9-i} bots</option>)}</select></label>}
      <button className="primary w-full">{join?'Join room':'Create room'} →</button>
    </form>
  </section>
}

function Room({s}:{s:State}) {
  const name = useRoom(r=>r.name)
  const me = s.members.find(m=>m.name===name)
  const host = s.host===name
  const g = s.game
  const lobby = g.phase==='LOBBY'
  const offset = useRoom(r=>r.offset)
  const connected = useRoom(r=>r.connected)
  const [addresses,setAddresses] = useState<string[]>([])
  const [address,setAddress] = useState(location.hostname)
  useEffect(()=>{
    if (['localhost','127.0.0.1','[::1]'].includes(location.hostname))
      fetch('/api/lan').then(r=>r.json()).then((ips:string[])=>{
        if (ips.length) {setAddresses(ips);setAddress(ips[0])}
      }).catch(()=>update({message:'Open the app using a network address to invite friends.'}))
  },[])
  const invite = new URL(location.href)
  invite.hostname = address
  invite.searchParams.set('room',s.code)
  const link = invite.href
  const ready = s.members.length===s.capacity && s.members.every(m=>m.bot || (m.online && m.ready))
  const mine = g.teams.find(t=>t.code===me?.team)
  if (!lobby) return <Game {...{s,name,offset,connected,send}}/>
  return <>
    <section className="flex flex-wrap items-center justify-between gap-3 my-6">
      <div><small>ROOM &nbsp; / &nbsp; {s.members.length} OF {s.capacity} HUMANS</small><h2 className="tracking-widest">{s.code}</h2></div>
      {addresses.length>1&&<label>Wi-Fi address<select value={address} onChange={e=>setAddress(e.target.value)}>{addresses.map(ip=><option key={ip}>{ip}</option>)}</select></label>}
      <button onClick={async()=>{
        try {await navigator.clipboard.writeText(link); update({message:'Invite link copied'})}
        catch {window.prompt('Copy invite link',link)}
      }}>Copy invite link</button>
    </section>
    <h2>{mine?'Your franchise · '+mine.name:'Choose your franchise'}</h2>
      <p>Selections lock immediately. Bots fill the remaining teams.</p>
      <div className="flex flex-wrap gap-2 my-4">{s.members.map(m=><span className="chip" key={m.name}>{m.name} {m.name===s.host?'★':''} · {m.bot?'Bot':!m.online?'Offline':m.ready?'Ready':m.team??'Picking'}</span>)}</div>
      <Shortlist code={s.code} name={name}/>
      {host&&<PreviewSettings s={s} send={send}/>}
      <div className="flex gap-2 mb-6">
        <button className="primary" disabled={!mine||me?.ready} onClick={()=>send({type:'ready'})}>{me?.ready?'Ready ✓':'I’m ready'}</button>
        {host&&<button disabled={!ready} onClick={()=>send({type:'start'})}>Start auction →</button>}
      </div>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 my-5">
      {g.teams.map(t=>{
        const owner=s.members.find(m=>m.team===t.code)
        return <article key={t.code} style={{borderLeft:'6px solid '+t.primaryColor}}>
          <div className="flex justify-between"><b style={{background:t.primaryColor,color:t.secondaryColor}}>{t.code}</b><strong>{money(t.purseLakh)}</strong></div>
          <h3 className="mt-3">{t.name}</h3><p>{t.players}/25 · {t.overseasSlots} overseas slots</p>
          {lobby&&!mine&&!owner?<button className="mt-3" onClick={()=>send({type:'pick',team:t.code})}>Pick {t.code}</button>:
            <div className="mt-3 truncate">{s.bots.includes(t.code)?'Bot':owner?owner.name+(owner.online?'':' · Offline'):'Unclaimed'}</div>}
          {host&&owner&&!owner.online&&!owner.bot&&<button onClick={()=>confirm('Permanently assign '+t.code+' to a bot?')&&send({type:'replace',team:t.code})}>Replace with bot</button>}
        </article>
      })}
    </div>
  </>
}
function App(){
  const {state,connected,message}=useRoom()
  const playing=state && state.game.phase!=='LOBBY'
  useEffect(()=>{
    if(!message||message.startsWith('Room ')||message.startsWith('Session ')) return
    const timer=setTimeout(()=>update({message:''}),3500)
    return ()=>clearTimeout(timer)
  },[message])
  return <main className={playing?'arena':''}>{!playing&&<header className="flex justify-between items-center"><strong>IPL <em>AUCTION</em></strong><small>{connected?'● CONNECTED':'○ OFFLINE'}</small></header>}
    {!connected&&state?<div className="lost" role="alert">Connection lost, reconnecting… Bidding is locked until the room syncs.</div>:
      (message||!connected)&&<div role="status">{message||'Connecting…'}</div>}
    {state?<Room s={state}/>:<Entry/>}</main>
}
class AppGuard extends Component<{children:ReactNode}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    return this.state.failed?<main><h2>We couldn’t display this room.</h2>
      <p>Reload to reconnect with your existing seat, or return to the lobby.</p>
      <button onClick={()=>location.reload()}>Reload room</button> <a href="/">Lobby</a>
    </main>:this.props.children
  }
}
createRoot(document.getElementById('root')!).render(<AppGuard><App/></AppGuard>)
