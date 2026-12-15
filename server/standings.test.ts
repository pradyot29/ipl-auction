import {expect,it} from 'vitest'
import {teams} from '../shared/index'
import base from '../shared/data/retained.json'
import {balance} from '../client/src/Results'

it('accounts for every starting player once',()=>{
  for(const team of teams)expect(Object.values(base[team.code]).flat()).toHaveLength(team.players)
  expect(new Set(Object.values(base).flatMap(t=>Object.values(t).flat())).size).toBe(182)
})
it('scores complete balance above a one-role squad',()=>{
  expect(balance([5,2,5,8])).toBe(100)
  expect(balance([20,0,0,0])).toBe(25)
})
