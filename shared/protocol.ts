import type { Auction, AuctionEvent } from '../server/auction.js'
import type { TeamCode } from './types.js'
export const emojis = ['🔥','👏','😮','😂','💸','🏏'] as const
export type Emoji = typeof emojis[number]

export interface Member {
  name: string
  team: TeamCode | null
  online: boolean
  ready: boolean
  bot: boolean
}
export interface State {
  revision:number
  code: string
  capacity: number
  host: string
  members: Member[]
  bots: TeamCode[]
  needs: Record<string,string[]>
  game: ReturnType<Auction['snapshot']>
  serverNow: number
  endsAt: number | null
  recent: AuctionEvent[]
  sales: { listNo:number; team:TeamCode; amountLakh:number }[]
  reactions: { name:string; emoji:Emoji; at:number }[]
}
export function cleanName(raw:string){
  return raw.normalize('NFKC').replace(/\s+/gu,' ').trim()
}
export type Intent =
  | {type:'skip_set';setNo:number;round:AuctionEvent['round']}
  | {type:'skip_uncapped'}
  | {type:'settings'; preview:State['game']['preview']}
  | {type:'skip_preview'}
  | { type:'react'; emoji:Emoji }
  | { type: 'create'; name: string; capacity: number }
  | { type: 'join'; name: string; code: string; token?: string }
  | { type: 'pick' | 'replace'; team: TeamCode }
  | { type: 'place_bid'; listNo: number; round: AuctionEvent['round']; amountLakh: number }
  | { type: 'speed'; speed: import('./speed.js').Speed }
  | { type: 'ready' | 'start' | 'pause' | 'resume' | 'skip' | 'end' }

export type Reply = { error: string } | { code: string; name: string; token: string }
export interface Requests {
  intent: (action: Intent, ack: (reply: Reply) => void) => void
  clock: (ack: (time: number) => void) => void
}
export interface Updates {
  state: (state: State) => void
  expired: () => void
  displaced: () => void
}
