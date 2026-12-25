import type { Account, AppState, Position } from '../types/koda'
import { createAccount, openPositions, sellPosition } from './account'
import { NOT_ASKED } from './realPlan'
import type { RealBook, RealTrade } from './realPlan'

// Live mode uses real money. Its account is only a plan: autopilot writes down
// what it wants to do, and each step becomes real when you approve it in your
// wallet. This file keeps the plan the same as what really happened.

/** A buy that never reached your wallet is forgotten after this long. */
const MISSED_MS = 90_000

/** Your money is in your wallet, so the plan starts with nothing. */
export const createLiveAccount = (): Account => ({
  ...createAccount(),
  cashUsd: 0,
})

/** Takes a planned buy out again, and says why it did not happen. */
export function dropPlan(account: Account, id: string, why: string): Account {
  const position = account.positions.find((item) => item.id === id)
  if (!position) return account
  return {
    ...account,
    positions: account.positions.filter((item) => item.id !== id),
    activity: account.activity.map((item) =>
      item.id === `buy-${id}`
        ? {
            ...item,
            outcome: 'skipped',
            amountUsd: 0,
            reasons: [{ topic: 'not bought', text: why }],
            coinId: position.coinId,
          }
        : item,
    ),
  }
}

const isOlder = (at: string, now: string) =>
  new Date(now).getTime() - new Date(at).getTime() > MISSED_MS

/** koda is asking for prices, and your wallet opens in a moment. */
const isPreparing = (buy: RealTrade, now: string) =>
  buy.status === 'failed' && buy.note === NOT_ASKED && !isOlder(buy.at, now)

function settle(
  account: Account,
  book: RealBook,
  position: Position,
  now: string,
): Account {
  const buy = book.trades.find(
    (trade) => trade.side === 'buy' && trade.positionId === position.id,
  )
  if (!buy) {
    return isOlder(position.openedAt, now)
      ? dropPlan(account, position.id, 'it did not reach your wallet in time')
      : account
  }
  if (isPreparing(buy, now)) return account
  if (buy.status === 'failed' || buy.status === 'declined') {
    return dropPlan(account, position.id, buy.note ?? 'it did not go through')
  }
  const sold = book.trades.some(
    (trade) => trade.buyId === buy.id && trade.status === 'done',
  )
  if (sold) return sellPosition(account, position.id, now, 'you sold it')
  if (buy.usd === position.sizeUsd) return account
  // Your limit made the real buy smaller than the plan.
  return {
    ...account,
    positions: account.positions.map((item) =>
      item.id === position.id ? { ...item, sizeUsd: buy.usd } : item,
    ),
  }
}

/** Buys that still have to be paid from the money in your wallet. */
function waitingUsd(account: Account, book: RealBook, now: string): number {
  return openPositions(account)
    .filter((position) => {
      const buy = book.trades.find((item) => item.positionId === position.id)
      return (
        !buy ||
        buy.status === 'asking' ||
        buy.status === 'sent' ||
        isPreparing(buy, now)
      )
    })
    .reduce((sum, position) => sum + position.sizeUsd, 0)
}

/** Makes the plan match your real trades and the real money in your wallet. */
export function syncLive(
  account: Account,
  book: RealBook,
  walletUsd: number,
  now: string,
): Account {
  const next = openPositions(account).reduce(
    (current, position) => settle(current, book, position, now),
    account,
  )
  return {
    ...next,
    cashUsd: Math.max(0, walletUsd - waitingUsd(next, book, now)),
  }
}

/**
 * Older versions had a made-up market in practice mode and paper money in live
 * mode. Paper money on the real market is practice now, so it moves there. The
 * made-up account is left behind, and live starts empty.
 */
export function upgradeMarket(state: AppState): AppState {
  if (state.market === 'solana') return state
  return {
    ...state,
    market: 'solana',
    mode: 'practice',
    practice: state.live,
    live: { ...createLiveAccount(), rules: state.live.rules },
  }
}
