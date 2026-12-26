import type { Account, Position } from '../types/koda'
import { YOU } from './account'

// Decides which real trade comes next. The live account holds the plan, and
// real trades follow it inside your limits.

export type RealStatus =
  /** Waiting for you to answer in your wallet. */
  | 'asking'
  /** Approved and on its way. */
  | 'sent'
  | 'done'
  | 'failed'
  | 'declined'
  /** It may have gone through. koda never repeats these on its own. */
  | 'unsure'

/**
 * The note of a trade that koda is still preparing. It is saved as failed from
 * the start, so a page that closes now can never leave a doubt.
 */
export const NOT_ASKED = 'it stopped before your wallet was asked'
/** The note of a sale that has nothing left to sell. */
export const NOT_HELD = 'this coin is no longer in your wallet'

export interface RealTrade {
  id: string
  at: string
  side: 'buy' | 'sell'
  wallet: string
  mint: string
  symbol: string
  /** What a buy was planned to cost. 0 for a sale. */
  usd: number
  status: RealStatus
  /** The planned trade that a buy follows. */
  positionId?: string
  /** For sales: the real buy that is being sold. */
  buyId?: string
  signature?: string
  note?: string
  /** From the finished transaction: coins moved, in the smallest unit. */
  coins?: string
  /** From the finished transaction: how your SOL changed, fees included. */
  lamports?: number
}

export interface RealBook {
  /** You read the warning and set your limits. */
  agreed: boolean
  maxTradeUsd: number
  maxDayUsd: number
  /** Newest first. */
  trades: RealTrade[]
}

const DAY_MS = 24 * 60 * 60 * 1000
/** Later than this, the price has moved on. */
const MAX_BUY_AGE_MS = 60_000
const RETRY_SELL_MS = 30_000
const MAX_SELL_TRIES = 3
/** Sales that never reached your wallet cost nothing, so koda tries longer. */
const MAX_PREPARE_TRIES = 20
const MAX_RETRY_MS = 10 * 60_000

const spent = (status: RealStatus) =>
  status !== 'failed' && status !== 'declined'
const msBetween = (from: string, to: string) =>
  new Date(to).getTime() - new Date(from).getTime()

/** Dollars used for real buys in the last 24 hours. Unsure ones count. */
export function spentToday(book: RealBook, now: string): number {
  return book.trades
    .filter(
      (trade) =>
        trade.side === 'buy' &&
        spent(trade.status) &&
        msBetween(trade.at, now) < DAY_MS,
    )
    .reduce((sum, trade) => sum + trade.usd, 0)
}

/** Why a real buy is not allowed, or null when it is. */
export function checkRealBuy(
  book: RealBook,
  usd: number,
  now: string,
): string | null {
  if (!book.agreed) return 'set up real money first'
  if (!(usd > 0)) return 'the amount is not valid'
  if (usd > book.maxTradeUsd) {
    return `your limit is $${book.maxTradeUsd} per trade`
  }
  if (spentToday(book, now) + usd > book.maxDayUsd) {
    return `it would pass your limit of $${book.maxDayUsd} a day`
  }
  return null
}

/** Real buys that were not sold yet. */
export function realHoldings(book: RealBook): RealTrade[] {
  const sold = new Set(
    book.trades
      .filter((trade) => trade.side === 'sell' && spent(trade.status))
      .map((trade) => trade.buyId),
  )
  return book.trades.filter(
    (trade) =>
      trade.side === 'buy' &&
      trade.status === 'done' &&
      // Without coins there is nothing to sell, and trying would hold up the rest.
      Boolean(trade.coins) &&
      trade.coins !== '0' &&
      !sold.has(trade.id),
  )
}

/**
 * The newest trades for the list, with everything that still needs you: coins
 * to sell and trades without an answer. Of a sale that was tried again and
 * again, only the last try is shown.
 */
export function tradesToShow(book: RealBook, most: number): RealTrade[] {
  const needed = new Set(realHoldings(book).map((trade) => trade.id))
  const tried = new Set<string>()
  const list = book.trades.filter(({ side, status, buyId, signature }) => {
    if (side !== 'sell' || status !== 'failed' || !buyId || signature) return true
    if (tried.has(buyId)) return false
    tried.add(buyId)
    return true
  })
  return list.filter(
    (trade, index) =>
      index < most ||
      needed.has(trade.id) ||
      ['asking', 'sent', 'unsure'].includes(trade.status),
  )
}

/**
 * May koda try this sale again by itself? A busy price service must not end a
 * stop loss, so those tries only wait a little longer each time.
 */
function maySellAgain(tries: RealTrade[], now: string): boolean {
  // You said no, so it is up to you now.
  if (tries.some((trade) => trade.status === 'declined')) return false
  if (tries.some((trade) => trade.note === NOT_HELD)) return false
  const asked = tries.filter((trade) => trade.signature)
  if (asked.length >= MAX_SELL_TRIES || tries.length >= MAX_PREPARE_TRIES) {
    return false
  }
  if (tries.length === 0) return true
  const wait = Math.min(RETRY_SELL_MS * 2 ** (tries.length - 1), MAX_RETRY_MS)
  return msBetween(tries[0].at, now) >= wait
}

export type NextTrade =
  | { side: 'buy'; position: Position; usd: number }
  | { side: 'sell'; buy: RealTrade }

/** Sales first. Buys only when they are fresh and inside your limits. */
export function nextRealTrade(
  account: Account,
  book: RealBook,
  wallet: string,
  armedAt: string,
  now: string,
): NextTrade | null {
  // Real trades are switched off in settings, so there are no sales either.
  if (!book.agreed) return null
  for (const buy of realHoldings(book)) {
    if (buy.wallet !== wallet || !buy.positionId) continue
    const planned = account.positions.find((item) => item.id === buy.positionId)
    if (!planned?.closedAt) continue
    const tries = book.trades.filter((trade) => trade.buyId === buy.id)
    if (!maySellAgain(tries, now)) continue
    return { side: 'sell', buy }
  }

  for (const position of account.positions) {
    if (position.closedAt || position.followId === YOU) continue
    if (msBetween(armedAt, position.openedAt) < 0) continue
    if (msBetween(position.openedAt, now) > MAX_BUY_AGE_MS) continue
    if (book.trades.some((trade) => trade.positionId === position.id)) continue
    const usd = Math.min(position.sizeUsd, book.maxTradeUsd)
    if (checkRealBuy(book, usd, now)) continue
    return { side: 'buy', position, usd }
  }
  return null
}
