import type {Entry} from './squads'

export function position(p:Entry){
  return p.role==='BOWL'?p.bowlingType??'BOWL':p.role
}
const overseas=(list:Entry[])=>list.filter(p=>p.isOverseas).length
const value=(p:Entry)=>Math.log1p(p.priceLakh/100)
const priority=['BAT','WK','AR','BOWL']

// Reward role coverage first, then compare prices with diminishing returns.
function score(team:Entry[]){
  const count=(role:string)=>team.filter(p=>p.role===role).length
  const bowlers=count('BOWL')
  const batters=count('BAT')+count('WK')
  const options=team.filter(p=>p.role==='BOWL'||p.role==='AR')
  const pace=options.filter(p=>p.bowlingType==='PACE').length
  const spin=options.filter(p=>p.bowlingType==='SPIN').length
  return 100*Math.min(1,count('WK'))+10*Math.min(4,batters)+8*Math.min(2,count('AR'))
    +10*Math.min(4,bowlers)+12*Math.min(5,options.length)
    +8*Math.min(2,pace)+8*Math.min(1,spin)+Math.min(3,pace)+Math.min(2,spin)
    +team.reduce((sum,p)=>sum+value(p),0)
}

export function lineup(squad:Entry[]){
  const ranked=[...squad].sort((a,b)=>b.priceLakh-a.priceLakh||a.name.localeCompare(b.name,'en'))
  const xi:Entry[]=[]
  // With four overseas starters the bench must have four domestic options.
  const allowed=(team:Entry[])=>overseas(team)<=4&&
    (overseas(team)<4||ranked.filter(p=>!p.isOverseas).length>=11)
  while(xi.length<11){
    let best:Entry|undefined,high=-Infinity
    for(const p of ranked){
      if(xi.includes(p)||!allowed([...xi,p]))continue
      const n=score([...xi,p])
      if(n>high){best=p;high=n}
    }
    if(!best)break
    xi.push(best)
  }
  // Revisit early picks after the overseas slots and specialist roles fill.
  let improved=true
  while(improved){
    improved=false
    let high=score(xi)
    for(let i=0;i<xi.length;i++)for(const p of ranked){
      if(xi.includes(p))continue
      const trial=xi.slice()
      trial[i]=p
      if(!allowed(trial))continue
      const n=score(trial)
      if(n>high+1e-6){xi[i]=p;high=n;improved=true}
    }
  }
  xi.sort((a,b)=>priority.indexOf(a.role)-priority.indexOf(b.role)||b.priceLakh-a.priceLakh)
  const bench=ranked.filter(p=>!xi.includes(p)&&(!p.isOverseas||overseas(xi)<4))
  const subs:Entry[]=[]
  for(const match of [
    (p:Entry)=>p.role==='BAT'||p.role==='WK',
    (p:Entry)=>position(p)==='PACE',
    (p:Entry)=>position(p)==='SPIN',
    (p:Entry)=>p.role==='AR'
  ]){
    const pick=bench.find(p=>!subs.includes(p)&&match(p))
    if(pick)subs.push(pick)
  }
  for(const p of bench)if(subs.length<4&&!subs.includes(p))subs.push(p)
  return {xi,subs}
}
