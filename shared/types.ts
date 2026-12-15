export const codes = ["LSG", "KKR", "SRH", "DC", "MI", "CSK", "RR", "PBKS", "RCB", "GT"] as const
export type TeamCode = typeof codes[number]
export interface Team {
  code: TeamCode
  name: string
  primaryColor: `#${string}`
  secondaryColor: `#${string}`
  purseLakh: number
  players: number
  maxPlayers: 25
  slots: number
  overseasSlots: number
}

export interface Player {
  listNo: number
  setNo: number
  setCode: string
  firstName: string
  surname: string
  country: string
  stateAssoc: string | null
  dob: string
  age: number
  specialism: "BATTER" | "ALL-ROUNDER" | "WICKETKEEPER" | "BOWLER"
  battingStyle: "RHB" | "LHB"
  bowlingStyle: string | null
  testCaps: number | null
  odiCaps: number | null
  t20Caps: number | null
  ipl2026Matches: number | null
  ipl2026Team: TeamCode | null
  capStatus: "Capped" | "Uncapped" | "Associate"
  reservePriceLakh: number
  isOverseas: boolean
}
