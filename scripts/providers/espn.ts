import {load} from 'cheerio'
import {fullName,slug,type Line,type Numbers} from '../../shared/playerData'
import type {Player} from '../../shared/types'
import {espnId} from './wiki'
import {get} from './http'
import {birth,number,type Provider} from './types'
async function profile(p:Player){
  const id=espnId(p)
  if(!id)return
  const source='https://www.espncricinfo.com/cricketers/'+slug(p)+'-'+id
  const $=load(await get(source))
  const {month,d,y}=birth(p)
  if(!$('title').text().toLowerCase().includes(fullName(p).toLowerCase())||
    !new RegExp(month+' 0?'+d+', '+y).test($('body').text()))return
  return {$,source}
}
export const espn:Provider={
  async getPhoto(p){
    const page=await profile(p)
    const url=page?.$('meta[property="og:image"]').attr('content')
    if(page && url?.includes('espncdn.com/') && /headshot|players|playerid/i.test(url))
      return {url,source:page.source,credit:'ESPNcricinfo',license:'Copyright holder retains rights; reuse permission unverified'}
  },
  async getStats(p){
    const page=await profile(p)
    if(!page)return
    const {$,source}=page
    const data:Numbers={}
    $('table').each((_,table)=>{
      const keys=$(table).find('thead th').toArray().map(x=>$(x).text().trim())
      const bowling=keys.includes('Wkts')
      $(table).find('tbody tr').each((_,row)=>{
        const cells=$(row).children()
        const format=cells.first().text().trim()
        if(!/^(T20s?|IPL)$/.test(format))return
        const key=format==='IPL'?'ipl':'t20'
        const line:Line=data[key]??={}
        const read=(field:string)=>keys.includes(field)?number(cells.eq(keys.indexOf(field)).text()):undefined
        line.matches=read('Mat')??line.matches
        if(bowling){line.wickets=read('Wkts');line.economy=read('Econ');line.bowlingAverage=read('Ave')}
        else{line.runs=read('Runs');line.strikeRate=read('SR');line.average=read('Ave')}
      })
    })
    if(data.ipl?.matches||data.t20?.matches)return {data,source}
  }
}
