import { expect, it } from 'vitest'
import { readBook } from './realBook'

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
