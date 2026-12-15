import { createServer } from 'node:http'
import { io, type Socket } from 'socket.io-client'
import { expect, it } from 'vitest'
import { attachRooms } from './rooms'
import type { Intent, Requests, State, Updates } from '../shared/protocol'

it('3 humans and 7 bots complete multiple lots, reconnect, replace and expire', async () => {
  const http = createServer()
  let time = 100000
  const server = attachRooms(http, () => time, () => 0.25)
  await new Promise<void>(resolve => http.listen(0, '127.0.0.1', resolve))
  const address = http.address()
  if (!address || typeof address === 'string') throw Error()
  const port = address.port; const clients: Socket<Updates, Requests>[] = []
  const states: State[] = []
  let expired = false
  function connect(i: number) {
    const c: Socket<Updates, Requests> = io('http://127.0.0.1:' + port, { forceNew:true, transports:['websocket'] })
    clients[i] = c; c.on('connect_error', e => console.log(e.message))
    c.on('state', s => { states[i] = s })
    c.on('expired', () => { expired = true })
  }
  const send = (i:number, a:Intent) => clients[i].timeout(2000).emitWithAck('intent', a)
  async function ok(i:number, a:Intent) {
    const result = await send(i,a)
    if ('error' in result) throw Error(result.error)
    return result
  }
  const wait = (predicate:()=>boolean) => expect.poll(predicate, { interval: 5 }).toBe(true)
  function advance(ms:number) { time += ms; server.pump() }
  try {
    for (let i=0;i<3;i++) connect(i)
    expect(await send(1,{type:'join',code:'00000',name:'Ben'})).toEqual({error:expect.stringMatching(/not found/)})
    for(const name of ['<b>Sam</b>','A\u202eB','A\nB',' '.repeat(5),'z'.repeat(25)])
      expect(await send(0,{type:'create',name,capacity:3})).toHaveProperty('error')
    const {code,name} = await ok(0,{type:'create',name:'  Anu   Patel  ',capacity:3})
    expect(name).toBe('Anu Patel')
    expect(code).toMatch(/^[A-Z0-9]{5}$/)
    await ok(1,{type:'join',code,name:'Ben'})
    const {token} = await ok(2,{type:'join',code,name:'Cam'})
    await ok(0,{type:'pick',team:'LSG'})
    expect(await send(1,{type:'pick',team:'LSG'})).toHaveProperty('error')
    expect(await send(0,{type:'pick',team:'MI'})).toHaveProperty('error')
    await ok(1,{type:'pick',team:'KKR'})
    await ok(2,{type:'pick',team:'MI'})
    expect(await send(0,{type:'start'})).toHaveProperty('error')
    for(let i=0;i<3;i++) await ok(i,{type:'ready'})
    await ok(0,{type:'start'})
    await wait(()=>states.every(s=>s.game.phase==='PREVIEW'&&s.endsAt===time+25000))
    expect(await send(1,{type:'skip_set',round:'main',setNo:1})).toEqual({error:'Host only'})
    expect(await send(0,{type:'skip_set',round:'main',setNo:2})).toEqual({error:'Set changed'})
    expect(await send(1,{type:'skip_uncapped'})).toEqual({error:'Host only'})
    expect(await send(1,{type:'skip_preview'})).toEqual({error:'Host only'})
    expect(await send(1,{type:'place_bid',listNo:1,round:'main',amountLakh:200})).toEqual({error:'Bidding locked during preview'})
    expect(await send(1,{type:'speed',speed:'5x'})).toEqual({error:'Host only'})
    await ok(0,{type:'speed',speed:'5x'})
    await wait(()=>states.every(s=>s.game.speed==='5x'&&s.endsAt===time+2000))
    await ok(0,{type:'speed',speed:'normal'})
    advance(24000)
    await ok(0,{type:'skip_preview'})
    await wait(()=>states.every(s=>s.game.phase==='LOT_ACTIVE'&&s.endsAt===time+20000))
    expect(states[0].recent).toHaveLength(0)
    expect(states[1].bots).toHaveLength(7)
    expect(await send(1,{type:'react',emoji:'<script>'} as unknown as Intent)).toEqual({error:'Invalid reaction'})
    await ok(1,{type:'react',emoji:'🔥'})
    await wait(()=>states[0].reactions[0]?.name==='Ben')
    expect(await send(1,{type:'react',emoji:'👏'})).toHaveProperty('error')
    expect(JSON.stringify(states[1])).not.toContain(token)
    expect(states[1].endsAt).toBe(time + 20000)
    expect(await send(1,{type:'pause'})).toEqual({error:'Host only'})
    const bid = {type:'place_bid',listNo:1,round:'main',amountLakh:200} as const
    const replies = await Promise.all([send(0,bid),send(1,bid)])
    expect(replies.filter(r=>'error' in r)).toEqual([{error:expect.stringMatching(/Outbid/)}])
    await ok(0,{type:'pause'})
    await wait(()=>states.every(s=>s.game.paused&&s.endsAt===null))
    const frozen=states[0].game
    expect(await send(2,{...bid,amountLakh:220})).toEqual({error:'Auction paused'})
    advance(50000)
    expect(states[2].game).toEqual(frozen)
    await ok(0,{type:'resume'})
    await wait(()=>states[2].endsAt===time+10000)
    for (let lot=1;lot<=2;lot++) {
      if(lot>1){
        await wait(()=>states.every(s=>s.game.phase==='PREVIEW'&&s.endsAt===time+25000))
        advance(25000)
        await wait(()=>states.every(s=>s.game.phase==='LOT_ACTIVE'&&s.endsAt===time+20000))
        expect(states[0].recent.some(e=>e.listNo===lot)).toBe(false)
      }
      advance(4000)
      await wait(()=>states[0].recent.some(e=>e.listNo===lot && e.type==='BID' && states[0].bots.includes(e.team)))
      advance(14000)
      await wait(()=>states.every(s=>s.game.phase==='SOLD' && s.game.player?.listNo===lot))
      expect(states[0].game.teams).toEqual(states[2].game.teams)
      expect(states[2].sales).toHaveLength(lot)
      expect(states[2].sales[lot-1].team).toBe(states[0].game.leader?.team)
      advance(2500)
      await wait(()=>states[0].game.player?.listNo===(lot===2?4:2))
    }
    await ok(0,{type:'settings',preview:{capped:7,uncapped:4,fast:2}})
    await wait(()=>states.every(s=>s.endsAt===time+7000))
    await ok(0,{type:'skip_preview'})
    expect(await send(1,bid)).toEqual({error:'Lot closed'})
    const live={...bid,listNo:4,amountLakh:75}
    await ok(0,live)
    advance(600)
    for(let i=0;i<5;i++)expect(await send(2,live)).toEqual({error:expect.stringMatching(/Outbid/)})
    expect(await send(2,live)).toEqual({error:expect.stringMatching(/Too many/)})
    clients[2].disconnect()
    await wait(()=>!states[0].members[2].online)
    expect(states[0].bots).not.toContain('MI')
    connect(2)
    expect(await send(2,{type:'join',name:'Cam',code})).toHaveProperty('error')
    await ok(2,{type:'join',name:'Cam',code,token})
    await wait(()=>states[0].members[2].online&&states[2].game.remainingMs===9400)
    expect(states[2]).toEqual(states[0])
    expect(states[2].game.teams.flatMap(t=>t.squad).filter(p=>p.source==="auction")).toHaveLength(2)
    expect(await send(2,live)).toEqual({error:expect.stringMatching(/Too many/)})
    expect(states[0].members[2].team).toBe('MI')
    // The initial timer reaching zero starts going once. A bid is still legal.
    time+=9400
    await ok(2,{...live,amountLakh:80})
    await wait(()=>states.every(s=>s.game.leader?.team==='MI'))
    expect(states[0].recent.at(-2)?.type).toBe('GOING_ONCE')
    // No intervening pump. The intent handler must settle before evaluating this bid.
    time+=14000
    expect(await send(1,{...live,amountLakh:85})).toEqual({error:'Lot closed'})
    await wait(()=>states.every(s=>s.sales.length===3))
    expect(states[0].sales.at(-1)).toEqual({listNo:4,team:'MI',amountLakh:80})
    clients[2].disconnect()
    await wait(()=>!states[0].members[2].online)
    await ok(0,{type:'replace',team:'MI'})
    await wait(()=>states[0].bots.includes('MI'))
    await ok(0,{type:'end'})
    advance(6*3600000)
    await wait(()=>expired)
  } finally {
    clients.forEach(c=>c.disconnect())
    await server.io.close()
  }
})
