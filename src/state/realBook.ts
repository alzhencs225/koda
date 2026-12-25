import { useSyncExternalStore } from 'react'
import type { RealBook, RealTrade } from '../engine/realPlan'

// Real trades are saved apart from the practice and paper accounts.

export const REAL_KEY = 'koda_real_v1'
const MAX_TRADES = 500

const EMPTY: RealBook = {
  agreed: false,
  maxTradeUsd: 5,
  maxDayUsd: 20,
  trades: [],
}

const isAmount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
const isText = (value: unknown) => typeof value === 'string'
const isMissingOr = (check: (value: unknown) => boolean) => (value: unknown) =>
  value === undefined || check(value)

function isTrade(value: unknown): value is RealTrade {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    ['id', 'at', 'wallet', 'mint', 'symbol'].every((key) => isText(item[key])) &&
    (item.side === 'buy' || item.side === 'sell') &&
    ['asking', 'sent', 'done', 'failed', 'declined', 'unsure'].includes(
      item.status as string,
    ) &&
    isAmount(item.usd) &&
    ['positionId', 'buyId', 'signature', 'note'].every((key) =>
      isMissingOr(isText)(item[key]),
    ) &&
    isMissingOr((coins) => isText(coins) && /^\d+$/.test(coins as string))(
      item.coins,
    ) &&
    isMissingOr(Number.isFinite)(item.lamports)
  )
}

/** Null when the saved text cannot be trusted. */
export function readBook(text: string | null): RealBook | null {
  if (text === null) return EMPTY
  try {
    const book = JSON.parse(text) as RealBook
    const fits =
      typeof book.agreed === 'boolean' &&
      isAmount(book.maxTradeUsd) &&
      isAmount(book.maxDayUsd) &&
      Array.isArray(book.trades) &&
      book.trades.every(isTrade)
    return fits ? book : null
  } catch {
    return null
  }
}

function load(): RealBook | null {
  try {
    return readBook(localStorage.getItem(REAL_KEY))
  } catch {
    return null
  }
}

let book = load() ?? EMPTY
const listeners = new Set<() => void>()

function publish(next: RealBook) {
  book = next
  for (const listener of listeners) listener()
}

// Another koda tab changed something.
addEventListener('storage', (event) => {
  if (event.key === REAL_KEY || event.key === null) publish(load() ?? EMPTY)
})

export const getBook = () => book

/** Reads what other tabs saved last. Limits have to count their trades too. */
export function refreshBook(): RealBook {
  const saved = load()
  if (saved) publish(saved)
  return book
}

/**
 * Throws when it cannot save, because a real trade that is not written down
 * could be made twice.
 */
export function updateBook(change: (book: RealBook) => RealBook) {
  const next = change(refreshBook())
  const trades = next.trades.slice(0, MAX_TRADES)
  try {
    localStorage.setItem(REAL_KEY, JSON.stringify({ ...next, trades }))
  } catch (error) {
    throw new Error('this browser does not let koda save', { cause: error })
  }
  publish({ ...next, trades })
}

export function changeTrade(id: string, change: Partial<RealTrade>) {
  updateBook((current) => ({
    ...current,
    trades: current.trades.map((trade) =>
      trade.id === id ? { ...trade, ...change } : trade,
    ),
  }))
}

export function useBook(): RealBook {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getBook)
}
