import { unzipSync,strFromU8 } from 'fflate'
import { fullName,slug,type Line } from '../../shared/playerData'
import { get } from './http'
import { espnId } from './wiki'
import type { Provider } from './types'

const archive='https://cricsheet.org/downloads/all_json.zip'
const iplZip='https://cricsheet.org/downloads/ipl_json.zip'
interface Delivery {
  batter:string;bowler:string;runs:{batter:number};extras?:{wides?:number;noballs?:number}
  wickets?:{kind:string;player_out:string}[]
}
interface Match {
  info:{match_type:string;gender:string;dates:string[];event?:{name:string};registry:{people:Record<string,string>};players:Record<string,string[]>}
  innings:{super_over?:boolean;overs:{deliveries:Delivery[]}[]}[]
}
function line(){return {runs:0,balls:0,wickets:0,legal:0,conceded:0,out:false}}
type Score=ReturnType<typeof line> & {date:string;ipl:boolean}
const logs=new Map<string,Score[]>()
function summary(scores:Score[]):Line|undefined{
  if(!scores.length)return
  const total=(k:'runs'|'balls'|'legal'|'conceded'|'wickets')=>scores.reduce((sum,s)=>sum+s[k],0)
  const ratio=(a:number,b:number)=>b?Number((a/b).toFixed(2)):undefined
  return {matches:scores.length,runs:total('runs'),strikeRate:ratio(total('runs')*100,total('balls')),
    average:ratio(total('runs'),scores.filter(s=>s.out).length),bowlingAverage:ratio(total('conceded'),total('wickets')),
    wickets:total('wickets'),economy:ratio(total('conceded')*6,total('legal'))}
}
export const cricsheet:Provider={
  async prepare(players){
    const records=(await get('https://cricsheet.org/register/people.csv')).toString().split(/\r?\n/).map(r=>r.split(','))
    const ids=new Map<string,string>()
    for(const p of players){
      const known:Record<string,string>={'sahil-parakh':'1451028','reece-topley':'461632','allah-mohammad-ghazanfar':'1326798',
        'tejasvi-dahiya':'1460372','ottneil-baartman':'535353','manvanth-kumar':'1392186','raj-limbani':'1410814'}
      const id=espnId(p)??known[slug(p)]
      const names=records.filter(r=>r[1]?.toLowerCase()===fullName(p).toLowerCase())
      const match=id?records.find(r=>r[9]===id):names.length===1?names[0]:null
      if(match)ids.set(match[0],slug(p))
    }
    const all=await get(archive)
    const bytes=all.length?all:await get(iplZip)
    const readme=unzipSync(bytes,{filter:f=>f.name==='README.txt'})
    const entries=strFromU8(readme['README.txt']).split('\n')
    const files=new Set(entries.flatMap(row=>{
      const [date,,format,gender,id]=row.split(' - ')
      return gender==='male' && date && !['Test','ODI','ODM','MDM'].includes(format)?[id+'.json']:[]
    }))
    // Inflate in bounded groups to avoid retaining an entire multi-season archive.
    const names=[...files]
    for(let i=0;i<names.length;i+=600){
      const part=new Set(names.slice(i,i+600))
      const matches=unzipSync(bytes,{filter:f=>part.has(f.name)})
      for(const raw of Object.values(matches)){
        const {info,innings}:Match=JSON.parse(strFromU8(raw))
        if(info.match_type!=='T20'||info.gender!=='male')continue
        const game=new Map<string,Score>()
        for(const name of Object.values(info.players??{}).flat()){
          const key=ids.get(info.registry.people[name])
          if(!key)continue
          const score={...line(),date:info.dates[0],ipl:info.event?.name==='Indian Premier League'}
          const history=logs.get(key)??[]
          history.push(score)
          logs.set(key,history)
          game.set(name,score)
        }
        if(!game.size)continue
        for(const inn of innings)if(!inn.super_over)for(const over of inn.overs)for(const d of over.deliveries){
          const bat=game.get(d.batter),bowl=game.get(d.bowler)
          if(bat){bat.runs+=d.runs.batter;if(!d.extras?.wides)bat.balls++}
          if(bowl){
            bowl.conceded+=d.runs.batter+(d.extras?.wides??0)+(d.extras?.noballs??0)
            if(!d.extras?.wides&&!d.extras?.noballs)bowl.legal++
          }
          for(const w of d.wickets??[]){
            const out=game.get(w.player_out)
            if(out&&w.kind!=='retired hurt')out.out=true
            if(bowl&&['bowled','caught','caught and bowled','lbw','stumped','hit wicket'].includes(w.kind))bowl.wickets++
          }
        }
      }
    }
  },
  async getPhoto(){return undefined},
  async getStats(p){
    const history=logs.get(slug(p))?.sort((a,b)=>b.date.localeCompare(a.date))
    if(!history)return
    const ipl=history.filter(s=>s.ipl)
    const bowling=p.specialism==='BOWLER'
    const recent=history.filter(s=>bowling?s.legal||s.conceded:s.balls||s.runs).slice(0,5)
    const form=recent.map(s=>bowling?s.wickets+'/'+s.conceded:s.runs+(s.out?'':'*')+'('+s.balls+')')
    return {source:'https://cricsheet.org/ (Cricsheet, CC BY 4.0, aggregated)',
      data:{recordedT20:summary(history),ipl:summary(ipl),season2026:summary(ipl.filter(s=>s.date.startsWith('2026'))),
        recent:form.length?form:undefined,formScope:form.length?'Available T20s through '+recent[0].date:undefined}}
  }
}
