import {rates} from '../../shared/speed'
import {useEffect,useRef,useState} from 'react'
import type {State} from '../../shared/protocol'
import {money,setName} from './format'
import {players as pool} from '../../shared/index'

let ctx:AudioContext|undefined, output:GainNode, crowd:GainNode
let level=Number(localStorage.getItem('ipl-volume')??.45)
let muted=localStorage.getItem('ipl-muted')==='yes'
let active=false
const calls={GOING_ONCE:'once',GOING_TWICE:'twice',SOLD:'sold'}
const clips=new Map<string,AudioBuffer>()
let currentCall:AudioBufferSourceNode|undefined
function stopCall(){
  currentCall?.stop()
  currentCall=undefined
}
function announce(stage:keyof typeof calls,rate:number){
  const buffer=clips.get(calls[stage])
  if(!ctx||!buffer||muted||!level||document.hidden)return
  const source=ctx.createBufferSource()
  source.buffer=buffer
  source.playbackRate.value=Math.max(1,rate*.4)
  source.connect(output)
  source.start(ctx.currentTime+(stage==='SOLD'?.08:0))
  currentCall=source
}
function mix(){
  if(!ctx)return
  const audible=!muted&&!document.hidden
  if(!audible||!level)stopCall()
  output.gain.setTargetAtTime(audible?level:0,ctx.currentTime,.02)
  crowd.gain.setTargetAtTime(active?.055:0,ctx.currentTime,.18)
}
function unlock(){
  if(!window.AudioContext)return
  if(!ctx){
    ctx=new AudioContext()
    const audio=ctx
    for(const name of Object.values(calls)){
      void fetch('/'+name+'.wav').then(r=>r.arrayBuffer()).then(data=>audio.decodeAudioData(data))
        .then(buffer=>clips.set(name,buffer)).catch(()=>console.warn('Unavailable audio cue',name))
    }
    output=ctx.createGain()
    output.gain.value=0
    output.connect(ctx.destination)
    crowd=ctx.createGain()
    crowd.gain.value=0
    crowd.connect(output)
    // Narrow noise bands with independent swells approximate overlapping voices.
    const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
    const samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
    for(const [i,f] of [260,470,810,1320].entries()){
      const source=ctx.createBufferSource()
      source.buffer=buffer
      source.loop=true
      const filter=ctx.createBiquadFilter()
      filter.type='bandpass'
      filter.frequency.value=f
      filter.Q.value=1.8
      const swell=ctx.createOscillator()
      swell.frequency.value=.22+i*.13
      const depth=ctx.createGain()
      depth.gain.value=.42
      const voice=ctx.createGain()
      voice.gain.value=.65
      swell.connect(depth).connect(voice.gain)
      source.connect(filter).connect(voice).connect(crowd)
      swell.start()
      source.start(0,i*.37)
    }
    mix()
  }
  if(ctx.state==='suspended')void ctx.resume()
}
window.addEventListener('pointerdown',unlock)
window.addEventListener('keydown',unlock)
document.addEventListener('visibilitychange',mix)
function note(hz:number,duration:number,delay=0,volume=.17,end=hz,type:OscillatorType='sine'){
  if(!ctx||muted||document.hidden)return
  const osc=ctx.createOscillator(), envelope=ctx.createGain(), t=ctx.currentTime+delay
  osc.type=type
  osc.frequency.setValueAtTime(hz,t)
  osc.frequency.exponentialRampToValueAtTime(end,t+duration)
  envelope.gain.setValueAtTime(.0001,t)
  envelope.gain.exponentialRampToValueAtTime(volume,t+.006)
  envelope.gain.exponentialRampToValueAtTime(.0001,t+duration)
  osc.connect(envelope).connect(output)
  osc.start(t)
  osc.stop(t+duration+.01)
}
function auctioneer(s:State,urgent:boolean){
  const {player:p,phase,leader,call,nextBidLakh,paused,round}=s.game
  if(!p)return 'That concludes the auction!'
  if(paused)return 'The auction is paused.'
  if(phase==='BREAK')return round==='accelerated'?'Last chance for the unsold players!':'Coming up, '+setName(p.setCode)+'.'
  if(phase==='PREVIEW')return 'Next up, '+p.firstName+' '+p.surname+' at '+money(p.reservePriceLakh)+'.'
  if(phase==='SOLD'&&leader)return 'Sold to '+leader.team+' for '+money(leader.amountLakh)+'!'
  if(phase==='UNSOLD')return p.surname+' goes unsold.'
  if(call)return call==='GOING_ONCE'?'Going once…':'Going twice… Last chance!'
  if(urgent)return leader?'Under five seconds! Can anyone beat '+leader.team+'?':'Any interest at the base price?'
  if(!leader)return 'Bidding is open. Who will start us off?'
  const out=s.game.teams.find(t=>t.code!==leader.team && t.slots && t.purseLakh>=leader.amountLakh && t.purseLakh<(nextBidLakh??0))
  if(out)return out.code+' can’t match the next bid with '+money(out.purseLakh)+' left!'
  return leader.team+' at '+money(leader.amountLakh)+'! '+(leader.amountLakh>=500?'Big money for the '+p.specialism.toLowerCase()+'!':'Who will raise it?')
}

export function Live({s,offset}:{s:State;offset:number}){
  const g=s.game
  const [quiet,setQuiet]=useState(muted)
  const [volume,setVolume]=useState(level)
  const [talk,setTalk]=useState(false)
  const [warning,setWarning]=useState('')
  const key=[g.player?.listNo,g.round,g.eventCount,s.endsAt].join('-')
  const line=auctioneer(s,warning===key)
  const last=useRef(g.eventCount)
  useEffect(()=>{
    active=!g.paused&&g.phase!=='COMPLETE'
    mix()
    return ()=>{active=false;stopCall();mix()}
  },[g.paused,g.phase])
  useEffect(()=>{
    const e=s.recent.at(-1)
    if(last.current===g.eventCount)return
    last.current=g.eventCount
    stopCall()
    if(g.phase==='LOT_ACTIVE'&&g.call&&e?.type===g.call)announce(g.call,rates[g.speed])
    if(e?.type==='BID'){note(880,.23);note(1320,.31,.055)}
    if(e?.type==='SOLD'||e?.type==='UNSOLD'){
      note(820,.085,0,.46,145,'triangle')
      note(175,.29,.012,.55,61)
      if(e.type==='SOLD'&&g.phase==='SOLD'){
        announce('SOLD',rates[g.speed])
        ;[392,494,587,784,988].forEach((n,i)=>note(n,.62,.65+i*.11,.24,n,'triangle'))
      }
    }
  },[s.recent,g.eventCount,g.phase,g.call,g.speed])
  useEffect(()=>{
    if(g.phase!=='LOT_ACTIVE'||g.call||!s.endsAt||g.paused)return
    const id=setTimeout(()=>{
      setWarning(key)
      note(146,.82,0,.24,112,'triangle')
      note(220,.65,.23,.15,230)
    },Math.max(0,s.endsAt-offset-Date.now()-4999/rates[g.speed]))
    return ()=>clearTimeout(id)
  },[key,g.phase,g.call,s.endsAt,g.paused,offset,g.speed])
  useEffect(()=>{
    if(g.call||g.phase==='SOLD'||!talk||quiet||document.hidden||!window.speechSynthesis)return
    const synth=window.speechSynthesis
    const voice=synth.getVoices().find(v=>v.localService&&v.lang.startsWith('en'))
    if(!voice)return
    const speech=new SpeechSynthesisUtterance(line.replaceAll('Rs ','rupees ').replaceAll(' Cr',' crore').replaceAll(' L ',' lakh '))
    speech.voice=voice
    speech.volume=volume
    speech.rate=1.14
    synth.speak(speech)
    return ()=>synth.cancel()
  },[line,quiet,talk,volume,g.phase,g.call])
  return <section className="booth"><div className="comment"><small>AUCTIONEER</small><span key={line}>{line}</span></div>
    <div className="sound"><button onClick={()=>{
      muted=!muted;setQuiet(muted);localStorage.setItem('ipl-muted',muted?'yes':'no');mix()
    }}>{quiet?'Unmute':'Mute'}</button>
    <input aria-label="Volume" type="range" min="0" max="1" step=".05" value={volume} onChange={e=>{
      level=+e.target.value;setVolume(level);localStorage.setItem('ipl-volume',String(level));mix()
    }}/>
    {'speechSynthesis' in window&&<button aria-pressed={talk} onClick={()=>{
      if(!talk&&!speechSynthesis.getVoices().some(v=>v.localService&&v.lang.startsWith('en')))return alert('No local English voice available on this device.')
      setTalk(!talk)
    }}>Voice {talk?'on':'off'}</button>}</div></section>
}

export function starKey(code:string,name:string){return 'ipl-stars:'+code+':'+name}
export function stars(code:string,name:string):number[]{
  try{
    const ids=JSON.parse(localStorage.getItem(starKey(code,name))??'[]')
    return Array.isArray(ids)?ids.filter(Number.isSafeInteger):[]
  }catch{return []}
}
export function Shortlist({code,name}:{code:string;name:string}){
  const [ids,setIds]=useState(()=>stars(code,name))
  const [term,search]=useState('')
  const [only,filter]=useState(false)
  const list=pool.filter(p=>(!only||ids.includes(p.listNo))&&[p.firstName,p.surname,p.country,p.specialism,p.setCode].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
  return <details className="shortlist"><summary>★ Shortlist · {ids.length} players</summary>
    <input placeholder="Search name, country, role or set" value={term} onChange={e=>search(e.target.value)}/>
    <button onClick={()=>filter(!only)}>{only?'All players':'Starred only'}</button>
    <div>{list.map(p=>{
      const saved=ids.includes(p.listNo)
      return <button key={p.listNo} aria-pressed={saved} onClick={()=>{
        const next=saved?ids.filter(i=>i!==p.listNo):[...ids,p.listNo]
        setIds(next);localStorage.setItem(starKey(code,name),JSON.stringify(next))
      }}><span>{saved?'★':'☆'} {p.firstName} {p.surname}<p>{p.country} · {p.specialism}</p></span>{money(p.reservePriceLakh)}</button>
    })}{!list.length&&<p>No matching players</p>}</div></details>
}
