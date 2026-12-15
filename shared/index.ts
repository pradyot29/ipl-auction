import {eligible} from './squads'
import pool from './data/players.json'
import franchises from './data/teams.json'
import type { Player, Team } from './types'
export * from './types'
export const players = pool.filter(eligible) as readonly Player[]
export const teams = franchises as readonly Team[]
