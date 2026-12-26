import { firstFollow, saveFollow } from '../engine/account'
import { planFor } from './chosenPlan'
import { getBook } from '../state/realBook'
import { updateAccount } from '../state/store'
import type { Follow, Mode } from '../types/koda'

/** Real trades start as small as the limit you chose. */
export function newFollow(mode: Mode, id: string, name: string): Follow {
  const sizeUsd = mode === 'live' ? Math.max(1, getBook().maxTradeUsd) : 50
  const plan = planFor(id)
  return {
    ...firstFollow(id, name, sizeUsd),
    ...plan,
    // Real trades are always sold as a whole.
    ...(plan && mode === 'live' && { sellHalf: false, restProfitPct: 0 }),
  }
}

/** Your first trader starts autopilot, but only with pretend money. */
export const startCopying = (mode: Mode, follow: Follow) =>
  updateAccount(mode, (account) => ({
    ...saveFollow(account, follow),
    autopilot:
      mode === 'practice' && (account.autopilot || account.follows.length === 0),
  }))

/** Everything you chose for one trader, but for another one. */
export const sameSettings = (follow: Follow, other: Follow): Follow => ({
  ...other,
  id: follow.id,
  name: follow.name,
  // You may have paused the other one.
  active: follow.active,
})
