import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import sharp from 'sharp'
import {players} from '../shared/index'
import {fullName,slug,type Numbers,type Stats,type Photo} from '../shared/playerData'
import {providers} from './providers/config'
import {get} from './providers/http'
import type {Player} from '../shared/types'

const folder='shared/data/'
const images='client/public/players/'
mkdirSync(images,{recursive:true})
function read<T>(name:string):Record<string,T>{
  const file=folder+name+'.json'
  return existsSync(file)?JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,'')):{}
}
function save(name:string,data:unknown){
  const file=folder+name+'.json'
  writeFileSync(file+'.tmp',JSON.stringify(data,null,2)+'\n')
  renameSync(file+'.tmp',file)
}
const overrides=read<{photoUrl?:string;credit?:string;license?:string;stats?:Numbers}>('overrides')
const photos=read<Photo>('player-photos')
const stats=read<Stats>('player-stats')
const only=process.argv.indexOf('--only')
const query=process.argv[only+1]?.trim().toLowerCase()
const selected=players.filter(p=>only<0||slug(p)===query||fullName(p).toLowerCase()===query)
if(!selected.length)throw Error('Use --only "First Name Surname" or an exact slug')
if(new Set(players.map(slug)).size!==players.length)throw Error('Duplicate player slug')
const todo=selected.filter(p=>only>=0||process.argv.includes('--rebuild')||overrides[slug(p)]||!stats[slug(p)]||
  (photos[slug(p)]&&!existsSync(images+slug(p)+'.jpg')))
if(todo.length)for(const provider of new Set(providers.photos)){
  try{await provider.prepare?.(todo)}catch(error){console.warn('Provider preparation failed',String(error))}
}
async function fetchPhoto(p:Player){
  const key=slug(p)
  const manual=overrides[key]
  const fallback=manual?.photoUrl
  for(const provider of [null,...providers.photos]){
    try {
      const photo=provider?await provider.getPhoto(p):fallback?{url:fallback,source:fallback,credit:manual?.credit??'Manual override',license:manual?.license??'Unspecified'}:undefined
      if(!photo||!/^https?:\/\//.test(photo.url))continue
      const bytes=await get(photo.url)
      if(!bytes.length)continue
      const input=sharp(bytes,{limitInputPixels:40000000})
      const info=await input.metadata()
      if(!info.width||info.width<70||!info.height||info.height<70)continue
      const jpg=await input.rotate().resize(480,640,{fit:'inside',withoutEnlargement:true}).jpeg({quality:87}).toBuffer()
      writeFileSync(images+key+'.jpg',jpg)
      photos[key]=photo
      break
    }catch(err){console.warn(key,'photo',String(err))}
  }
}
async function fetchOne(p:Player){
  const key=slug(p)
  const manual=overrides[key]
  const data:Numbers={}
  const source:string[]=[]
  for(const provider of providers.stats){
    try{
      const result=await provider.getStats(p)
      if(!result)continue
      const before=JSON.stringify(data)
      for(const k of ['t20','recordedT20','ipl','season2026'] as const){
        const line=result.data[k]
        if(line)data[k]={...line,...JSON.parse(JSON.stringify(data[k]??{}))}
      }
      if(result.data.recent?.length&&!data.recent){
        data.recent=result.data.recent.slice(0,5)
        data.formScope=result.data.formScope
      }
      if(JSON.stringify(data)!==before)source.push(result.source)
    }catch(err){console.warn(key,'stats',String(err))}
  }
  const observed=data.recordedT20
  if(observed&&data.t20&&observed.matches===data.t20.matches&&observed.runs===data.t20.runs&&
    (data.t20.wickets===undefined||observed.wickets===data.t20.wickets)){
    data.t20={...observed,...data.t20}
    delete data.recordedT20
  }
  if(manual?.stats){
    for(const k of ['t20','ipl','season2026'] as const)if(manual.stats[k])data[k]={...data[k],...manual.stats[k]}
    if(manual.stats.recent){data.recent=manual.stats.recent.slice(0,5);data.formScope=manual.stats.formScope??'Manual'}
    source.unshift('Manual override')
  }
  const full=data.recent?.length===5&&data.season2026?.matches!==undefined&&
    [data.t20,data.ipl].every((x,i)=>x&&[x.matches,x.runs,x.strikeRate,x.wickets,x.economy,
      ...(i===0?[x.average,x.bowlingAverage]:[])].every(Number.isFinite))
  if(source.length||!stats[key]||stats[key].confidence==='none')
    stats[key]={source,fetchedAt:new Date().toISOString(),confidence:full?'full':source.length?'partial':'none',...data}
}
for(const [i,p] of todo.entries()){
  try{await fetchPhoto(p)}catch(e){console.warn(fullName(p),String(e))}
  if(i%10===0)console.log('Photos',i+1,'/',todo.length,Object.keys(photos).length,'saved')
  save('player-photos',photos)
}
if(todo.length)for(const provider of providers.stats.filter(p=>!providers.photos.includes(p))){
  try{await provider.prepare?.(todo)}catch(error){console.warn('Stats preparation failed',String(error))}
}
for(const [i,p] of todo.entries()){
  try{await fetchOne(p)}catch(e){console.warn(fullName(p),String(e))}
  stats[slug(p)]??={source:[],confidence:'none',fetchedAt:new Date().toISOString()}
  save('player-photos',photos)
  save('player-stats',stats)
  const n=Math.floor(24*(i+1)/todo.length)
  process.stdout.write('\r['+'='.repeat(n)+' '.repeat(24-n)+'] '+(i+1)+'/'+todo.length+' '+fullName(p).padEnd(42))
}
const hasPhoto=(p:Player)=>photos[slug(p)]&&existsSync(images+slug(p)+'.jpg')
const missing=selected.filter(p=>!hasPhoto(p)&&stats[slug(p)].confidence==='none').map(fullName)
const report=['Players '+selected.length,'Photos '+selected.filter(hasPhoto).length,
  ...['full','partial','none'].map(c=>c+' stats '+selected.filter(p=>stats[slug(p)].confidence===c).length),
  'Nothing found '+missing.length,...missing].join('\n')
console.log('\n'+report)
if(only<0)writeFileSync('player-data-report.txt',report+'\n')
