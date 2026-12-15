import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { io,type Socket } from 'socket.io-client'
import { attachRooms } from '../server/rooms'
import { players,teams } from '../shared/index'
import type { Intent, Requests, State, Updates } from '../shared/protocol'

const speed=process.argv.includes('--5x')?'5x':'fast'
let now=100000, seed=2027
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const http=createServer()
const server=attachRooms(http,()=>now,random)
await new Promise<void>(resolve=>http.listen(0,'127.0.0.1',resolve))
const address=http.address()
if(!address||typeof address==='string')throw Error('No port')
const names=['Asha','Ben','Chris']
const codes=['MI','LSG','KKR'] as const
const inbox:State[][]=[[],[],[]]
const clients:Socket<Updates,Requests>[]=names.map((_,i)=>{
  const c:Socket<Updates,Requests>=io('http://127.0.0.1:'+address.port,{forceNew:true,transports:['websocket']})
  c.on('state',s=>inbox[i].push(s))
  return c
})
let sent=0
server.io.on('connection',socket=>socket.onAnyOutgoing((event,state:State)=>{
  if(event==='state')sent=state.revision
}))
async function send(i:number,intent:Intent){
  const reply=await clients[i].timeout(4000).emitWithAck('intent',intent)
  if('error' in reply)throw Error(reply.error)
  return reply
}
const main:number[]=[], retry:number[]=[], unsold:number[]=[]
let frames=0,humanBids=0,botBids=0,maxSquad=0,maxForeign=0,minPurse=Infinity,revision=0
const winners=new Set<number>()
const ledger=structuredClone([...teams])
async function synchronized(){
  const timeout=Date.now()+5000
  while(inbox.some(q=>!q.length)){
    if(Date.now()>timeout)throw Error('Missing state at revision '+sent)
    await new Promise<void>(resolve=>setImmediate(resolve))
  }
  const [s,b,c]=inbox.map(q=>q.shift()!)
  assert.equal(s.revision,++revision)
  assert.equal(s.revision,sent)
  assert.deepEqual(b,s)
  assert.deepEqual(c,s)
  const g=s.game
  assert.equal(g.speed,speed)
  assert.equal(s.bots.length,7)
  assert.equal(g.paused,false)
  const p=g.player
  if(g.phase==='PREVIEW'&&p)(g.round==='main'?main:retry).push(p.listNo)
  if(g.phase==='UNSOLD'&&p&&g.round==='main')unsold.push(p.listNo)
  if(g.phase==='LOT_ACTIVE'&&g.leader&&!g.call){
    if(s.bots.includes(g.leader.team))botBids++
    else humanBids++
  }
  if(g.phase==='SOLD'&&p){
    assert(!winners.has(p.listNo))
    winners.add(p.listNo)
    const sale=s.sales.at(-1)!
    assert.equal(sale.listNo,p.listNo)
    const t=ledger.find(t=>t.code===sale.team)!
    t.players++
    t.slots--
    t.purseLakh-=sale.amountLakh
    if(p.isOverseas)t.overseasSlots--
  }
  assert.equal(s.sales.length,winners.size)
  for(const [i,t] of g.teams.entries()){
    const expected=ledger[i]
    assert(t.players<=25&&t.overseasPlayers<=8&&t.purseLakh>=0)
    assert.equal(t.players,expected.players)
    assert.equal(t.slots,expected.slots)
    assert.equal(t.overseasPlayers,8-expected.overseasSlots)
    assert.equal(t.purseLakh,expected.purseLakh)
    maxSquad=Math.max(maxSquad,t.players)
    maxForeign=Math.max(maxForeign,t.overseasPlayers)
    minPurse=Math.min(minPurse,t.purseLakh)
  }
  frames++
  return s
}
try{
  const {code}=await send(0,{type:'create',name:names[0],capacity:3})
  for(let i=1;i<3;i++)await send(i,{type:'join',name:names[i],code})
  for(let i=0;i<3;i++){
    await send(i,{type:'pick',team:codes[i]})
    await send(i,{type:'ready'})
  }
  await send(0,{type:'speed',speed})
  await Promise.all(clients.map(c=>c.timeout(4000).emitWithAck('clock')))
  for(const q of inbox){assert.equal(q.at(-1)?.revision,sent);q.length=0}
  revision=sent
  await send(0,{type:'start'})
  let state=await synchronized()
  while(state.game.phase!=='COMPLETE'){
    assert(frames<20000,'Auction stalled')
    const g=state.game,p=g.player!,price=g.nextBidLakh
    const who=(p.listNo+g.eventCount)%3
    const t=g.teams.find(t=>t.code===codes[who])!
    if(price&&!g.call&&g.leader?.team!==t.code&&t.slots&&(!p.isOverseas||t.overseasSlots)&&
      price<=t.maxAllowedBid&&price<=p.reservePriceLakh*2&&
      (p.listNo%4===0||t.players<18||p.listNo>160)){
      now+=speed==='5x'?150:400
      await send(who,{type:'place_bid',listNo:p.listNo,round:g.round,amountLakh:price})
    }else{
      for(let n=0;sent===revision;n++){
        assert(n<160,'No progress')
        now+=100
        server.pump()
      }
    }
    state=await synchronized()
  }
  assert.deepEqual(main,players.map(p=>p.listNo))
  assert.deepEqual(retry,unsold)
  assert(humanBids>0&&botBids>0)
  assert(ledger.every(t=>t.players>=18))
  assert(inbox.every(q=>q.length===0))
  console.log({main:main.length,accelerated:retry.length,sales:winners.size,humanBids,botBids,
    synchronizedRevisions:frames,desyncs:0,maxSquad,maxForeign,minPurseLakh:minPurse})
  console.table(ledger.map(t=>({team:t.code,players:t.players,overseas:8-t.overseasSlots,leftLakh:t.purseLakh})))
}finally{
  clients.forEach(c=>c.disconnect())
  await server.io.close()
}
