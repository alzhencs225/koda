import { checkCoinRules } from '../engine/rules'
import { applyNews, gatherNews } from '../live/liveRound'
import { scanCoins } from '../live/scan'
import type { Account, AppState } from '../types/koda'
import { describeActivity, describeCoin, newActivity } from './alerts'

// One step of the bot. scripts/bot.mjs repeats it and saves the result.

export {
  isLockedBackup,
  lockBackup,
  readBackup,
  unlockBackup,
} from '../state/backup'
export { sendAlert, toMessages } from './alerts'

/** At most this many coins per scan, so your phone stays calm. */
const MAX_COINS = 3

export interface StepResult {
  state: AppState
  lines: string[]
}

/** Checks your traders once, the same way the website does. */
export async function botStep(
  state: AppState,
  tellSkips: boolean,
): Promise<StepResult> {
  const before: Account = { ...state.practice, autopilot: true }
  const news = await gatherNews(before, state.rpcUrl)
  const practice = applyNews(before, news, new Date().toISOString())
  const lines = newActivity(before, practice)
    .filter((item) => tellSkips || item.outcome !== 'skipped')
    .map(describeActivity)
  return { state: { ...state, practice }, lines }
}

/** Coins that started moving since the last scan and pass your rules. */
export async function scanStep(
  account: Account,
  seen: Set<string>,
): Promise<string[]> {
  const first = seen.size === 0
  const fresh = (await scanCoins('hot')).filter((coin) => !seen.has(coin.id))
  for (const coin of fresh) seen.add(coin.id)
  // The first scan only learns what is already moving.
  if (first) return []
  return fresh
    .filter(
      ({ quote }) =>
        checkCoinRules(
          { ...quote, traderBuyUsd: Infinity, chasePct: 0 },
          account.rules,
        ).length === 0,
    )
    .slice(0, MAX_COINS)
    .map(describeCoin)
}
