import type { Player } from '../../shared/types'
import type { Numbers,Photo } from '../../shared/playerData'
export interface Result { data:Numbers; source:string }
export interface Provider {
  prepare?(players:Player[]):Promise<void>
  getPhoto(p:Player):Promise<Photo|undefined>
  getStats(p:Player):Promise<Result|undefined>
}
export const birth=(p:Player)=>{
  const [d,m,y]=p.dob.split('/').map(Number)
  return {d,m,y,month:new Date(Date.UTC(y,m-1,d)).toLocaleString('en',{month:'long',timeZone:'UTC'})}
}
export function number(raw:string|undefined){
  const s=raw?.replace(/,/g,'').trim()
  return s && /^\d+(\.\d+)?$/.test(s)?Number(s):undefined
}
