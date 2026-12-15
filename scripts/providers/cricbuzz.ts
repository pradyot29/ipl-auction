import { load } from 'cheerio'
import { fullName,slug,type Line } from '../../shared/playerData'
import type {Player} from '../../shared/types'
import {birth,number,type Provider} from './types'
import {get} from './http'
import {buzzUrl} from './directory'

async function profile(p:Player){
  const source=await buzzUrl(p)
  if(!source)return
  const $=load(await get(source))
  $('script').remove()
  const {month,d,y}=birth(p)
  if(!$('title').text().toLowerCase().startsWith(fullName(p).toLowerCase()+' profile')||
    !$('body').text().includes(month+' '+String(d).padStart(2,'0')+', '+y))return
  return {$,source}
}
export const cricbuzz:Provider={
  async getPhoto(p){
    const page=await profile(p)
    const url=page?.$('img').first().attr('src')
    if(page && url?.startsWith('https://static.cricbuzz.com/') && url.includes('/'+slug(p)+'.jpg') && !url.includes('/c182026/'))
      return {url,source:page.source,credit:'Cricbuzz',license:'Copyright holder retains rights; reuse permission unverified'}
  },
  async getStats(p){
    const page=await profile(p)
    if(!page)return
    const {$,source}=page
    const ipl:Line={}
    // The T20 column here means internationals only. Never substitute it for all T20s.
    $('table').each((_,table)=>{
      const col=$(table).find('thead th').toArray().findIndex(th=>$(th).text().trim()==='IPL')
      if(col<0)return
      const bowling=$(table).text().includes('Wickets')
      $(table).find('tbody tr').each((_,row)=>{
        const cells=$(row).children()
        const label=cells.first().text().trim()
        const value=number(cells.eq(col).text())
        if(value===undefined)return
        if(label==='Matches')ipl.matches=value
        if(!bowling && label==='Runs')ipl.runs=value
        if(!bowling && label==='SR')ipl.strikeRate=value
        if(label==='Wickets')ipl.wickets=value
        if(label==='Eco')ipl.economy=value
      })
    })
    if(ipl.matches)return {data:{ipl},source}
  }
}
