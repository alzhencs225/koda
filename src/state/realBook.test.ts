import { expect, it } from 'vitest'
import type { RealBook } from '../engine/realPlan'
import { readBook, shorten } from './realBook'

const WALLET = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'
const trade = {
  id: 'a',
  at: '2026-12-25T10:00:00.000Z',
  side: 'buy',
  wallet: WALLET,
  mint: WALLET,
  symbol: 'bonk',
  usd: 5,
  status: 'done',
}
const book = { agreed: true, maxTradeUsd: 10, maxDayUsd: 40, trades: [trade] }

it('reads a book back as it was', () => {
  expect(readBook(null)?.agreed).toBe(false)
  expect(readBook(JSON.stringify(book))).toEqual(book)
})

it('keeps the good trades and asks for your limits again after damage', () => {
  const odd = { ...book, trades: [trade, { ...trade, at: 'soon' }] }
  const read = readBook(JSON.stringify(odd))
  // What you spent today still counts, and nothing new is bought by itself.
  expect(read?.trades).toEqual([trade])
  expect(read?.agreed).toBe(false)
  expect(readBook(JSON.stringify({ ...book, maxDayUsd: -1 }))?.agreed).toBe(false)
  expect(readBook('{oops')).toBeNull()
})

it('never forgets a coin you own or a trade without an answer', () => {
  const make = (id: string, change = {}) => ({ ...trade, id, ...change })
  const long = {
    ...book,
    // Newest first.
    trades: [
      make('new', { status: 'failed' }),
      make('sale', { side: 'sell', buyId: 'sold' }),
      make('old failed', { status: 'failed' }),
      make('sold', { coins: '5' }),
      make('unsure', { status: 'unsure' }),
      make('owned', { coins: '5' }),
    ],
  } as RealBook
  expect(shorten(long, 2).map((item) => item.id)).toEqual([
    'new',
    'sale',
    'unsure',
    'owned',
  ])
  expect(shorten(long, 6)).toBe(long.trades)
})
