import {wikipedia} from './wiki'
import {espn} from './espn'
import {cricbuzz} from './cricbuzz'
import {cricsheet} from './cricsheet'
import type {Provider} from './types'
export const providers:{photos:Provider[];stats:Provider[]}={
  photos:[wikipedia,espn,cricbuzz],
  stats:[espn,cricbuzz,wikipedia,cricsheet]
}
