import { load } from 'cheerio'
import type { Player } from '../../shared/types'
import { fullName,slug,type Photo,type Line } from '../../shared/playerData'
import { json,wikiSearch } from './http'
import { birth,number,type Provider } from './types'

interface Page {pageid:number; title:string;description?:string;extract?:string;pageimage?:string;thumbnail?:{source:string};pageprops?:{'wikibase-shortdesc'?:string}}
const pages=new Map<string,Page>()
const bios=new Map<number,string>()
const images=new Map<string,Photo>()
// Alternative article titles checked against the auction birth dates.
const titles:Record<string,string>={
  'aman-khan':'Aman Hakim Khan','ottneil-baartman':'Ottniel Baartman',
  'allah-mohammad-ghazanfar':'Allah Ghazanfar','m-nidheesh':'M. D. Nidheesh',
  'tejasvi-dahiya':'Tejasvi Singh Dahiya','tom-balkin':'Thomas Balkin'
}
export function matches(p:Player,page:Page){
  const {d,y,month}=birth(p)
  const title=page.title.split(' (')[0].toLowerCase().replace(/[^a-z0-9]/g,'')
  if(title!==(titles[slug(p)]??fullName(p)).toLowerCase().replace(/[^a-z0-9]/g,''))return false
  if(!/cricketer/i.test((page.description??'')+' '+(page.pageprops?.['wikibase-shortdesc']??'')))return false
  const bio=page.extract??''
  const date=bio.match(/born\s+(\d{1,2})\s+(\w+)\s+(\d{4})/i)
  return date ? +date[1]===d && date[2]===month && +date[3]===y : bio.includes(String(y))
}

export function parseBox(text:string):Line|undefined {
  const fields=new Map([...text.split(/\n}}/)[0].matchAll(/^\s*\|\s*(\w+)\s*=\s*([^\n]*)/gm)].map(m=>[m[1],m[2]]))
  for(const i of [1,2,3,4]){
    const format=fields.get('column'+i)?.replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g,'$1').trim()
    if(!/^(T20s?|Twenty20)$/i.test(format??''))continue
    const n=(key:string)=>number(fields.get(key+i))
    const runs=n('runs'),balls=n('deliveries'),wickets=n('wickets'),bowlingAverage=n('bowl_avg')
    const line={matches:n('matches'),runs,average:n('bat_avg'),wickets,bowlingAverage,
      strikeRate:n('bat_sr'),economy:n('economy')}
    // No estimated economy from rounded averages.
    if(line.matches && (runs!==undefined||balls||wickets))return line
  }
}
export function espnId(p:Player){
  const id=pages.get(slug(p))?.pageid
  const src=id?bios.get(id)?.match(/^\s*\|\s*source\s*=\s*(\S+)/im)?.[1]:''
  return src?.includes('cricinfo')?src.match(/(\d{4,8})(?:\.html)?\/?$/)?.[1]:undefined
}
const clean=(s?:string)=>load(s??'').text().replace(/\s+/g,' ').trim()
async function batch(group:Page[]){
  const api='?action=query&format=json&formatversion=2&'
  const revisions=await json('https://en.wikipedia.org/w/api.php'+api+'prop=revisions&rvprop=content&rvslots=main&pageids='+group.map(p=>p.pageid).join('%7C'))
  for(const row of revisions.query?.pages??[])bios.set(row.pageid,row.revisions?.[0]?.slots?.main?.content??'')
  const files=group.filter(p=>p.pageimage&&p.thumbnail)
  if(!files.length)return
  const meta=await json('https://commons.wikimedia.org/w/api.php'+api+'prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=500&titles='+encodeURIComponent(files.map(p=>'File:'+p.pageimage).join('|')))
  for(const row of meta.query?.pages??[]){
    const info=row.imageinfo?.[0], m=info?.extmetadata
    const key=row.title.slice(5).replaceAll(' ','_')
    if(!m?.LicenseShortName?.value || !info.thumburl)continue
    images.set(key,{url:info.thumburl,source:info.descriptionurl,license:m.LicenseShortName.value,
      licenseUrl:m.LicenseUrl?.value,credit:clean(m.Artist?.value)||clean(m.Credit?.value)||'Wikimedia Commons'})
  }
}
export const wikipedia:Provider={
  async prepare(players){
    const verified:Page[]=[]
    for(const p of players){
      const result=await wikiSearch(fullName(p)).catch(()=>null)
      const page=result?.query?.pages?.find((x:Page)=>matches(p,x))
      if(page){pages.set(slug(p),page);verified.push(page)}
      if(verified.length===20)await batch(verified.splice(0)).catch(console.warn)
      if(p.listNo%25===0)console.log('Wikipedia lookup',p.listNo)
    }
    if(verified.length)await batch(verified).catch(console.warn)
    console.log('Matched pages',pages.size,'licensed image candidates',images.size)
  },
  async getPhoto(p){
    const file=pages.get(slug(p))?.pageimage
    return file?images.get(file):undefined
  },
  async getStats(p){
    const id=pages.get(slug(p))?.pageid
    if(!id)return
    const t20=parseBox(bios.get(id)??'')
    if(t20)return {data:{t20},source:'https://en.wikipedia.org/?curid='+id}
  }
}
