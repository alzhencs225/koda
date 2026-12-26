import { checkCoinRules } from '../engine/rules'
import { ordersOf } from '../engine/orders'
import { alertCoins, ringAlerts } from '../engine/watchlist'
import { openPositions } from '../engine/account'
import { applyNews, gatherNews, gatherPrices } from '../live/liveRound'
import { listenToAll } from '../live/listen'
import type { Listener } from '../live/listen'
import { fetchQuotes, PUBLIC_RPC_URL, SOLANA_RPC_URL } from '../live/services'
import { scanCoins } from '../live/scan'
import type { Account, AppState } from '../types/koda'
import type { MakeLink } from './links'
import {
  describeActivity,
  describeAgreement,
  describeCoin,
  describeHit,
  newActivity,
} from './alerts'

// One step of the bot. scripts/bot.mjs repeats it and saves the result.

export {
  isLockedBackup,
  lockBackup,
  readBackup,
  unlockBackup,
} from '../state/backup'
export { sendAlert, toMessages } from './alerts'
export { walletsOf } from '../engine/account'
export { answer, plans, readCommand, report } from './commands'
export { readInbox } from './inbox'
export { linkMaker } from './links'
export { checkRpcUrl } from '../utils/validation'

/** At most this many coins per scan, so your phone stays calm. */
const MAX_COINS = 3

export interface StepResult {
  state: AppState
  lines: string[]
  /** A new transaction could not be read yet, so ask again soon. */
  unread: boolean
  /** Some wallets could not be read. Prices and targets still worked. */
  problem?: string
  /** The service needs a rest before koda asks about wallets again. */
  tired: boolean
}

interface StepOptions {
  tellSkips: boolean
  link?: MakeLink
  /** Only prices, to see if a trade reached a target. */
  quick?: boolean
}

/** True while something can happen because of a price. */
export const needsPrices = ({ practice }: AppState) =>
  openPositions(practice).length + ordersOf(practice).length > 0

/** Rings when a wallet does something. Your own connection is used alone. */
export const listenFor = (
  rpcUrl: string,
  wallets: string[],
  onMove: () => void,
): Listener =>
  listenToAll(
    rpcUrl ? [rpcUrl] : [PUBLIC_RPC_URL, SOLANA_RPC_URL],
    wallets,
    onMove,
  )

/** Checks your traders once, the same way the website does. */
export async function botStep(
  state: AppState,
  { tellSkips, link, quick = false }: StepOptions,
): Promise<StepResult> {
  const before: Account = { ...state.practice, autopilot: true }
  const news = quick
    ? await gatherPrices(before)
    : await gatherNews(before, state.rpcUrl)
  const practice = applyNews(before, news, new Date().toISOString())
  const lines = newActivity(before, practice)
    .filter((item) => tellSkips || item.outcome !== 'skipped')
    .map((item) => {
      const bought = practice.positions.find(
        (position) => item.id === `buy-${position.id}`,
      )
      const coinId = bought?.coinId ?? item.coinId
      const line = describeActivity(item, link, coinId)
      return coinId ? line + describeAgreement(practice, coinId) : line
    })
  const { unread = false, tired = false, problem } = news
  return { state: { ...state, practice }, lines, unread, tired, problem }
}

/** True while a coin on your watchlist has a price alert. */
export const hasAlerts = (state: AppState) => alertCoins(state).length > 0

/** Tells you about the price alerts that were reached. Each one rings once. */
export async function alertStep(
  state: AppState,
  link: MakeLink,
): Promise<{ state: AppState; lines: string[] }> {
  const found = ringAlerts(state, await fetchQuotes(alertCoins(state)))
  return { state: found.state, lines: found.hits.map((hit) => describeHit(hit, link)) }
}

/** Coins that started moving since the last scan and pass your rules. */
export async function scanStep(
  account: Account,
  seen: Set<string>,
  link: MakeLink,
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
    .map((coin) => describeCoin(coin, link))
}
