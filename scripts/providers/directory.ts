import {get} from './http'
import {slug} from '../../shared/playerData'
import type {Player} from '../../shared/types'
export const directory='https://www.cricbuzz.com/sitemap/cricket-player-profile.xml'
export async function buzzUrl(p:Player){
  // Public profile uses a shortened surname-only URL outside the current sitemap.
  if(slug(p)==='daryl-mitchell')return 'https://www.cricbuzz.com/profiles/10713/mitchell'
  const xml=(await get(directory)).toString()
  return [...xml.matchAll(/<loc>(https:\/\/www\.cricbuzz\.com\/profiles\/\d+\/[^<]+)<\/loc>/g)]
    .find(m=>m[1].endsWith('/'+slug(p)))?.[1]
}
