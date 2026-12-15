import type { State } from '../shared/protocol.js'
import type { Player, TeamCode } from '../shared/types.js'

type Game = State['game']
type Squad = Game['teams'][number]
type Role = 'keeper' | 'spin' | 'pace' | 'finisher'
interface Profile { aggression: number; bluff: number; needs: Role[] }

// Scenario assumptions, since retained-player roles aren't in the source data.
export const profiles: Record<TeamCode, Profile> = {
  MI:   { aggression: .94, bluff: .22, needs: ['spin','pace','finisher'] },
  RCB:  { aggression: .98, bluff: .25, needs: ['finisher','pace'] },
  CSK:  { aggression: .25, bluff: .05, needs: ['spin','keeper','finisher'] },
  GT:   { aggression: .42, bluff: .09, needs: ['pace','keeper'] },
  LSG:  { aggression: .78, bluff: .17, needs: ['pace','spin','keeper','finisher'] },
  KKR:  { aggression: .74, bluff: .19, needs: ['keeper','pace','finisher'] },
  SRH:  { aggression: .70, bluff: .14, needs: ['spin','pace','finisher'] },
  DC:   { aggression: .62, bluff: .12, needs: ['keeper','spin','pace','finisher'] },
  RR:   { aggression: .52, bluff: .11, needs: ['spin','pace'] },
  PBKS: { aggression: .67, bluff: .18, needs: ['keeper','pace','finisher'] }
}

export function roles(p: Player): Role[] {
  if (p.specialism === 'WICKETKEEPER') return ['keeper']
  if (p.specialism === 'BATTER') return p.age <= 26 || p.battingStyle === 'LHB' ? ['finisher'] : []
  const result: Role[] = []
  if (p.bowlingStyle) result.push(/Fast|Medium/i.test(p.bowlingStyle) ? 'pace' : 'spin')
  if (p.specialism === 'ALL-ROUNDER' && p.battingStyle === 'LHB') result.push('finisher')
  return result
}

// Shared scouting signal gives competing teams some agreement on breakout talent.
export function valuation(p: Player, talent: number, opinion: number) {
  const base = p.reservePriceLakh
  const role = { BATTER: 1, 'ALL-ROUNDER': 1.12, BOWLER: 1.06, WICKETKEEPER: 1.03 }[p.specialism]
  const country = p.country === 'India' ? 1.17 : p.country === 'Australia' || p.country === 'West Indies' ? 1.04 : 1
  const age = p.age <= 25 ? 1.12 : p.age >= 34 ? .81 : 1
  const caps = Math.min(120,p.t20Caps ?? 0)
  const estimate = p.capStatus === 'Capped'
    ? base * (1.55 + base / 100 + talent * 1.4) + 3.1 * caps
    : base + (p.capStatus === 'Associate' ? 40 : 0) + caps + 200 * talent ** 2
  return Math.round(Math.min(p.capStatus === 'Capped' ? 1500 : 300,
    estimate * role * country * age * (.78 + .42 * opinion)))
}

export interface Plan { team: TeamCode; price: number; delayMs: number; ceiling: number; late: boolean }
export class BotDesk {
  private gaps = new Map<TeamCode, Set<Role>>()
  private reports = new Map<number, number>()
  private limits = new Map<TeamCode, number>()
  private lot = ''
  constructor(private random: () => number = Math.random) {}

  private needs(code: TeamCode) {
    let gaps = this.gaps.get(code)
    if (!gaps) {
      gaps = new Set(profiles[code].needs)
      this.gaps.set(code,gaps)
    }
    return gaps
  }

  neededRoles(code:TeamCode){
    const titles={keeper:'wicketkeeper',pace:'pace',spin:'spin',finisher:'finisher'}
    return [...this.needs(code)].map(r=>titles[r])
  }

  settle(game: Game) {
    if (game.phase === 'SOLD' && game.leader && game.player) {
      for (const role of roles(game.player)) this.needs(game.leader.team).delete(role)
    }
  }

  private limit(t: Squad, p: Player, accelerated: boolean) {
    const profile = profiles[t.code]
    const fit = roles(p).some(r => this.needs(t.code).has(r))
    const early = !accelerated && p.listNo <= 80
    const aggression = profile.aggression
    const urgent = t.players < 18 && (accelerated || p.listNo > 120)
    const talent = this.reports.get(p.listNo) ?? this.random()
    this.reports.set(p.listNo,talent)
    const opinion = this.random()
    const value = valuation(p,talent,opinion)
    // Scout selectively, especially when only one overseas or squad slot remains.
    const capped = p.capStatus === 'Capped'
    const interest = (capped ? .37 + p.reservePriceLakh / 480 : .005 + 1.05 * talent ** 11)
      * (fit ? 1.35 : .85) * (.78 + aggression * .5)
      * (early && (t.slots <= 2 || (p.isOverseas && t.overseasSlots === 1)) ? .34 : 1)
    if (!urgent && t.slots <= 2 && !fit && talent < (t.slots === 1 ? .98 : .78) && opinion < .94) return 0
    if (!urgent && this.random() > interest) return 0
    const multiplier = (fit ? 1.18 : 1) * (1 + aggression * (early ? .19 : .11))
    const share = t.slots === 1 ? 1 : Math.min(.72, (fit ? .46 : .32) + aggression * .12 + .32/t.slots)
    const budget = Math.min(t.maxAllowedBid, Math.floor(t.purseLakh * share))
    return Math.min(urgent ? t.maxAllowedBid : budget, capped ? Math.min(1500,1300 + Math.floor(opinion * 225)) : 300,
      Math.max(urgent ? p.reservePriceLakh : 0, Math.round(value * multiplier)))
  }

  plan(game: Game, bots: readonly TeamCode[]): Plan | undefined {
    const p = game.player
    const price = game.nextBidLakh
    if (!p || !price || game.paused || game.phase !== 'LOT_ACTIVE') return
    const key = game.round + ':' + p.listNo
    if (this.lot !== key) {
      this.limits.clear()
      this.lot = key
    }
    let first: Plan | undefined
    for (const t of game.teams) {
      if (!bots.includes(t.code) || t.code === game.leader?.team || t.slots <= 0 ||
        (p.isOverseas && !t.overseasSlots) || price > t.maxAllowedBid) continue
      const ceiling = this.limits.get(t.code) ?? this.limit(t,p,game.round === 'accelerated')
      this.limits.set(t.code,ceiling)
      if (price > ceiling) continue
      const profile = profiles[t.code]
      // A bluff feigns hesitation or a quick counter, never a fake or unaffordable bid.
      const bluff = this.random() < profile.bluff
      const late = this.random() < (bluff ? .55 : .09)
      const reaction = 800 + Math.floor(3200 * this.random() ** (bluff ? 3 : .7 + profile.aggression))
      const delayMs = late ? Math.max(reaction, game.remainingMs - 400 - Math.floor(this.random()*900)) : reaction
      if (!first || delayMs < first.delayMs) first = { team:t.code, price, delayMs, ceiling, late }
    }
    return first
  }
}



