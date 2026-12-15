import type { Player } from './types.js'
export const fullName=(p:Player)=>p.firstName+' '+p.surname
export const slug=(p:Player)=>fullName(p).toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
export type Line=Partial<Record<'matches'|'runs'|'average'|'strikeRate'|'wickets'|'economy'|'bowlingAverage',number>>
export interface Numbers { t20?:Line; recordedT20?:Line; ipl?:Line; recent?:string[]; season2026?:Line; formScope?:string }
export interface Stats extends Numbers { source:string[];fetchedAt:string;confidence:'full'|'partial'|'none' }
export interface Photo { url:string;source:string;credit:string;license:string;licenseUrl?:string }

