import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
mkdirSync('.player-cache',{recursive:true})
let next = 0
const pending = new Map<string,Promise<Buffer>>()
let running = 0
const queue: (()=>void)[] = []
const failures = new Map<string,number>()
async function request(url:string) {
  const file = '.player-cache/'+createHash('sha256').update(url).digest('hex')
  if(existsSync(file) && (!process.argv.includes('--only')||url.endsWith('.zip')||url.endsWith('.csv'))) return readFileSync(file)
  if(running>=2) await new Promise<void>(resolve=>queue.push(resolve))
  running++
  const host = new URL(url).hostname
  try {
    for(let attempt=0;attempt<3;attempt++){
      if((failures.get(host)??0)>=3) throw Error(host+' unavailable')
      const start=Math.max(next,Date.now())
      next=start+1550+Math.floor(Math.random()*150)
      await sleep(start-Date.now())
      try {
        const res=await fetch(url,{signal:AbortSignal.timeout(url.endsWith('.zip')?1200000:18000),headers:{
          'User-Agent':'IPL-Auction-Offline/1.0 (personal cricket stats project; contact: https://github.com/pradyot29)'
        }})
        if(res.status===403) failures.set(host,3)
        if(res.status===429 || res.status>=500) {
          next=Math.max(next,Date.now()+(Number(res.headers.get('retry-after'))||3)*1000)
          throw Error(String(res.status))
        }
        if(!res.ok) {
          if(res.status===404)writeFileSync(file,'')
          return Buffer.alloc(0)
        }
        const data=Buffer.from(await res.arrayBuffer())
        writeFileSync(file,data)
        failures.delete(host)
        return data
      }catch(err){
        if(attempt===2){failures.set(host,(failures.get(host)??0)+1);throw err}
        await sleep(3000*2**attempt)
      }
    }
    return Buffer.alloc(0)
  } finally {running--;queue.shift()?.()}
}
export function get(url:string) {
  if(!pending.has(url)) pending.set(url,request(url).catch(()=>Buffer.alloc(0)))
  return pending.get(url)!
}
export async function json(url:string){
  return JSON.parse((await get(url)).toString()||'{}')
}
export const wikiSearch=(name:string)=>json('https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrlimit=4&gsrsearch='+encodeURIComponent(name+' cricketer')+'&prop=description%7Cpageimages%7Cextracts%7Cpageprops&exintro=1&explaintext=1&exlimit=4&piprop=name%7Cthumbnail&pithumbsize=500')

