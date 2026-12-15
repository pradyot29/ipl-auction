import {retained} from '../shared/squads'
import assert from 'node:assert/strict'
import { codes, players, teams } from '../shared/index'

const sets = new Map<string, number>()
const countries = new Map<string, number>()
assert.equal(players.length, 281)
for (const [i, p] of players.entries()) {
  assert.ok(p.listNo > (players[i-1]?.listNo??0))
  assert.equal(p.isOverseas, p.country !== 'India')
  assert.ok(p.country && p.firstName && p.surname && p.setCode)
  assert.ok(Number.isSafeInteger(p.reservePriceLakh) && p.reservePriceLakh > 0)
  assert.ok(!p.ipl2026Team || codes.includes(p.ipl2026Team))
  for (const n of [p.testCaps, p.odiCaps, p.t20Caps, p.ipl2026Matches]) {
    assert.ok(n === null || (Number.isSafeInteger(n) && n >= 0))
  }
  sets.set(p.setCode, (sets.get(p.setCode) ?? 0) + 1)
  assert.equal(p.setNo, sets.size)
  assert.equal([...sets.keys()].at(-1), p.setCode)
  countries.set(p.country, (countries.get(p.country) ?? 0) + 1)
}
assert.equal(sets.size, 39)
assert.deepEqual(teams.map(t => t.code).sort(), [...codes].sort())
console.table(teams.map(t=>{
  const squad=retained(t.code)
  const overseas=squad.filter(p=>p.isOverseas).length
  assert.equal(squad.length,t.players)
  assert.equal(overseas,8-t.overseasSlots)
  return {team:t.code,players:squad.length,overseas,slots:t.slots,overseasSlots:t.overseasSlots,purseLakh:t.purseLakh}
}))
let purse = 0, slots = 0, overseas = 0
for (const t of teams) {
  assert.equal(t.maxPlayers, 25)
  assert.equal(t.players + t.slots, t.maxPlayers)
  assert.ok(t.overseasSlots <= t.slots)
  for (const n of [t.purseLakh, t.players, t.slots, t.overseasSlots])
    assert.ok(Number.isSafeInteger(n) && n >= 0)
  purse += t.purseLakh
  slots += t.slots
  overseas += t.overseasSlots
}
console.log('PASS |', players.length, 'players |', sets.size, 'sets |', countries.size, 'countries')
console.log('Overseas', players.filter(p => p.isOverseas).length)
console.log(teams.length, 'teams |', purse, 'lakh |', slots, 'slots |', overseas, 'overseas slots')
for (const [label, map] of [['Sets', sets], ['Countries', countries]] as const) {
  console.log(label)
  const entries = [...map].map(([key, value]) => key + ' ' + value)
  while (entries.length) console.log(entries.splice(0, map === sets ? 6 : 3).join(' | '))
}
