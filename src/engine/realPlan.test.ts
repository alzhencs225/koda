import { expect, it } from 'vitest'
import type { Position } from '../types/koda'
import { createAccount } from './account'
import { checkRealBuy, nextRealTrade, NOT_HELD, realHoldings, spentToday, tradesToShow } from './realPlan'
import type { RealBook, RealTrade } from './realPlan'

const at = (seconds: number) =>
  new Date(Date.UTC(2026, 11, 25, 12, 0, seconds)).toISOString()

const paper = (id: string, change: Partial<Position> = {}): Position => ({
  id,
  followId: 'wallet1',
  traderName: 'one',
  coinId: `mint-${id}`,
  symbol: id,
  openedAt: at(10),
  sizeUsd: 50,
  entryPriceUsd: 1,
  ...change,
})
const account = (...positions: Position[]) => ({ ...createAccount(), positions })

const real = (id: string, change: Partial<RealTrade> = {}): RealTrade => ({
  id,
  at: at(11),
  side: 'buy',
  wallet: 'me',
  mint: 'mint-a',
  symbol: 'a',
  usd: 5,
  status: 'done',
  positionId: 'a',
  coins: '100',
  ...change,
})
const book = (...trades: RealTrade[]): RealBook => ({
  agreed: true,
  maxTradeUsd: 5,
  maxDayUsd: 12,
  trades,
})
const next = (positions: Position[], current: RealBook, now = at(20)) =>
  nextRealTrade(account(...positions), current, 'me', at(5), now)

it('follows a fresh paper buy, never above your limit', () => {
  expect(next([paper('a')], book())).toMatchObject({ side: 'buy', usd: 5 })
  expect(next([paper('a', { sizeUsd: 2 })], book())).toMatchObject({ usd: 2 })
})

it('leaves old buys, your own buys and repeats alone', () => {
  expect(next([paper('a', { openedAt: at(1) })], book())).toBeNull()
  expect(next([paper('a')], book(), at(90))).toBeNull()
  expect(next([paper('a', { followId: 'you' })], book())).toBeNull()
  for (const status of ['asking', 'sent', 'done', 'failed', 'declined', 'unsure'] as const) {
    expect(next([paper('a')], book(real('r', { status })))).toBeNull()
  }
})

it('stops at the daily limit and needs your agreement', () => {
  const full = book(
    real('1', { status: 'unsure' }),
    real('2', { status: 'sent' }),
    real('3', { status: 'declined' }),
  )
  expect(spentToday(full, at(20))).toBe(10)
  expect(checkRealBuy(full, 5, at(20))).toContain('a day')
  expect(checkRealBuy(full, 2, at(20))).toBeNull()
  expect(checkRealBuy(book(), 6, at(20))).toContain('per trade')
  expect(checkRealBuy({ ...book(), agreed: false }, 1, at(20))).toContain('set up')
  expect(checkRealBuy(book(), NaN, at(20))).toContain('not valid')
})

it('sells when the paper trade closed, and only for the same wallet', () => {
  const closed = paper('a', { closedAt: at(15), exitPriceUsd: 1 })
  expect(next([closed], book(real('r')))).toMatchObject({ side: 'sell' })
  // Real trades were switched off in settings.
  expect(next([closed], { ...book(real('r')), agreed: false })).toBeNull()
  expect(next([paper('a')], book(real('r')))).toBeNull()
  expect(next([closed], book(real('r', { wallet: 'other' })))).toBeNull()
})

it('tries a failed sale again, but stops when you say no', () => {
  const closed = paper('a', { closedAt: at(15), exitPriceUsd: 1 })
  const sale = (id: string, status: RealTrade['status'], second: number) =>
    real(id, { side: 'sell', buyId: 'r', positionId: undefined, status, at: at(second) })
  expect(next([closed], book(sale('s', 'failed', 16), real('r')))).toBeNull()
  expect(next([closed], book(sale('s', 'failed', 16), real('r')), at(50)))
    .toMatchObject({ side: 'sell' })
  expect(next([closed], book(sale('s', 'declined', 16), real('r')), at(50)))
    .toBeNull()
  expect(realHoldings(book(sale('s', 'unsure', 16), real('r')))).toEqual([])
  expect(realHoldings(book(sale('s', 'failed', 16), real('r')))).toHaveLength(1)
})

it('does not let a busy service end a stop loss', () => {
  const closed = paper('a', { closedAt: at(15), exitPriceUsd: 1 })
  const tries = (count: number, change: Partial<RealTrade> = {}) =>
    Array.from({ length: count }, (_, i) =>
      real(`s${i}`, {
        side: 'sell',
        buyId: 'r',
        positionId: undefined,
        status: 'failed',
        at: at(100),
        ...change,
      }),
    )
  const after = (seconds: number, ...sales: RealTrade[]) =>
    next([closed], book(...sales, real('r')), at(100 + seconds))
  // Each try waits twice as long as the one before, up to ten minutes.
  expect(after(119, ...tries(3))).toBeNull()
  expect(after(120, ...tries(3))).toMatchObject({ side: 'sell' })
  expect(after(600, ...tries(12))).toMatchObject({ side: 'sell' })
  expect(after(9_999, ...tries(20))).toBeNull()
  // Solana refused these, and each one cost a fee.
  expect(after(9_999, ...tries(3, { signature: 'x' }))).toBeNull()
  // There is nothing left to sell.
  expect(after(9_999, ...tries(1, { note: NOT_HELD }))).toBeNull()
})

it('is not held up by a buy without coins', () => {
  expect(realHoldings(book(real('r', { coins: '0' })))).toEqual([])
  expect(realHoldings(book(real('r', { coins: undefined })))).toEqual([])
})

it('always shows what still needs you, however old it is', () => {
  const sale = { side: 'sell', buyId: 'held', status: 'failed' } as const
  const list = book(
    real('try2', sale),
    real('try1', sale),
    real('new', { status: 'declined' }),
    real('old', { status: 'declined' }),
    real('lost', { status: 'unsure' }),
    real('held'),
  )
  const shown = tradesToShow(list, 2).map((trade) => trade.id)
  expect(shown).toEqual(['try2', 'new', 'lost', 'held'])
})
