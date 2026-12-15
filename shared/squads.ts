import records from './data/retained.json' with {type:'json'}
import config from './data/availability.json' with {type:'json'}
import type {Player,Team,TeamCode} from './types.js'

export const eligible=(p:{firstName:string;surname:string})=>!config.unavailable.includes(p.firstName+' '+p.surname)
export type Entry={name:string;role:string;bowlingType:string|null;priceLakh:number;isOverseas:boolean;traded:boolean;source:'retained'|'auction';listNo?:number}
export function retained(code:TeamCode):Entry[]{
  return records.filter(p=>p.team===code&&!p.removedAfterRetention).map(p=>({
    name:p.name,role:p.role,bowlingType:p.bowlingType,isOverseas:p.isOverseas,traded:p.traded,priceLakh:p.salaryLakh,source:'retained'
  }))
}
export function purchase(p:Player,priceLakh:number):Entry{
  return {name:p.firstName+' '+p.surname,role:({BATTER:'BAT',WICKETKEEPER:'WK','ALL-ROUNDER':'AR',BOWLER:'BOWL'})[p.specialism],
    bowlingType:p.bowlingStyle?(/fast|medium/i.test(p.bowlingStyle)?'PACE':'SPIN'):null,
    isOverseas:p.isOverseas,traded:false,priceLakh,source:'auction',listNo:p.listNo}
}
export function franchise(t:Team,squad=retained(t.code)){
  return {...t,squad,get players(){return squad.length},get slots(){return 25-squad.length},
    get overseasSlots(){return 8-squad.filter(p=>p.isOverseas).length}}
}
export function gaps(s:Entry[]){
  return {keeper:s.filter(p=>p.role==='WK').length<2,spin:s.filter(p=>p.bowlingType==='SPIN').length<4,
    pace:s.filter(p=>p.bowlingType==='PACE').length<6,finisher:s.filter(p=>p.role==='AR').length<5}
}
