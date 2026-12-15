import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {players} from '../shared/index'
import {slug,type Stats,type Photo} from '../shared/playerData'
import data from '../shared/data/player-stats.json'
import photos from '../shared/data/player-photos.json'
import {matches,parseBox} from '../scripts/providers/wiki'

it('requires a cricket biography and matching birth date',()=>{
  const page={pageid:1,title:'Bevon Jacobs',description:'New Zealand cricketer',extract:'born 6 May 2002'}
  expect(matches(players[0],page)).toBe(true)
  expect(matches(players[0],{...page,description:'actor'})).toBe(false)
  expect(matches(players[0],{...page,extract:'born 6 April 2002'})).toBe(false)
})
it('separates all T20s from international caps',()=>{
  expect(parseBox('|column1=T20I\n|matches1=16\n|column2=[[Twenty20 cricket|T20]]\n|matches2=60\n|runs2=1,296')).toMatchObject({matches:60,runs:1296})
})
it('ships 281 distinct local stat records and credit metadata for every cached JPEG',()=>{
  const keys=players.map(slug)
  expect(new Set(keys).size).toBe(281)
  expect(Object.keys(data)).toEqual(expect.arrayContaining(keys))
  for(const x of Object.values(data) as Stats[]){
    expect(x.recent?.length??0).toBeLessThanOrEqual(5)
    expect(['none','partial','full']).toContain(x.confidence)
  }
  for(const [key,meta] of Object.entries(photos) as [string,Photo][]){
    expect(Object.keys(data)).toContain(key)
    expect(meta.credit&&meta.license&&meta.source).toBeTruthy()
    expect(readFileSync('client/public/players/'+key+'.jpg').readUInt16BE(0)).toBe(0xffd8)
  }
})
