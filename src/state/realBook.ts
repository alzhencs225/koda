import { useSyncExternalStore } from 'react'
import { realHoldings } from '../engine/realPlan'
import type { RealBook, RealTrade } from '../engine/realPlan'
import { cleanDate } from '../utils/clean'
import { isSolanaAddress } from '../utils/validation'
import { flushVault, onVaultChange, refresh, vault } from './vault'

// Real trades are saved apart from the practice and live accounts.

export const REAL_KEY = 'koda_real_v1'
const MAX_TRADES = 500

const EMPTY: RealBook = {
  agreed: false,
  maxTradeUsd: 5,
  maxDayUsd: 20,
  trades: [],
}

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
const isText = (value: unknown) => typeof value === 'string'
const isAddress = (value: unknown) =>
  typeof value === 'string' && isSolanaAddress(value)
const isMissingOr = (check: (value: unknown) => boolean) => (value: unknown) =>
  value === undefined || check(value)

function isTrade(value: unknown): value is RealTrade {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    ['id', 'symbol'].every((key) => isText(item[key])) &&
    cleanDate(item.at) !== null &&
    isAddress(item.wallet) &&
    isAddress(item.mint) &&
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

/**
 * Null when the saved text is no book at all. When only a part is wrong, the
 * good trades stay, and you have to agree to your limits again before koda
 * prepares another real trade.
 */
export function readBook(text: string | null): RealBook | null {
  if (text === null) return EMPTY
  try {
    const book = JSON.parse(text) as Partial<RealBook>
    if (!Array.isArray(book.trades)) return null
    const trades = book.trades.filter(isTrade)
    const { agreed, maxTradeUsd, maxDayUsd } = book
    const fits =
      typeof agreed === 'boolean' &&
      isAmount(maxTradeUsd) &&
      isAmount(maxDayUsd) &&
      trades.length === book.trades.length
    return fits
      ? { agreed, maxTradeUsd, maxDayUsd, trades }
      : { ...EMPTY, trades }
  } catch {
    return null
  }
}

function load(): RealBook | null {
  try {
    return readBook(vault.getItem(REAL_KEY))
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
onVaultChange((name) => {
  if (name === REAL_KEY) publish(load() ?? EMPTY)
})

export const getBook = () => book

/** Reads what other tabs saved last. Limits have to count their trades too. */
export async function refreshBook(): Promise<RealBook> {
  await refresh(REAL_KEY)
  return book
}

/**
 * Leaves out the oldest trades of a long list, but never a coin you still own
 * or a trade without an answer. koda would forget to sell or to check those.
 */
export function shorten(current: RealBook, most = MAX_TRADES): RealTrade[] {
  const { trades } = current
  if (trades.length <= most) return trades
  const held = new Set(realHoldings(current).map((trade) => trade.id))
  return trades.filter(
    (trade, index) =>
      index < most ||
      held.has(trade.id) ||
      ['asking', 'sent', 'unsure'].includes(trade.status),
  )
}

/**
 * Resolves when it is safely on the disk, and fails when it cannot save. A real
 * trade that is not written down could be made twice.
 */
export async function updateBook(change: (book: RealBook) => RealBook) {
  await refreshBook()
  const next = change(book)
  const trades = shorten(next)
  vault.setItem(REAL_KEY, JSON.stringify({ ...next, trades }))
  publish({ ...next, trades })
  await flushVault()
}

export function changeTrade(id: string, change: Partial<RealTrade>) {
  return updateBook((current) => ({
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
