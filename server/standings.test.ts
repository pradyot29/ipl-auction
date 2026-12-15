import {expect,it} from 'vitest'
import {teams} from '../shared/index'
import {retained} from '../shared/squads'
import {balance} from '../client/src/Results'

it('accounts for every starting player once',()=>{
  for(const team of teams)expect(retained(team.code)).toHaveLength(team.players)
  expect(new Set(teams.flatMap(t=>retained(t.code).map(p=>p.name))).size).toBe(182)
})
it('scores complete balance above a one-role squad',()=>{
  expect(balance([5,2,5,8])).toBe(100)
  expect(balance([20,0,0,0])).toBe(25)
})
