import { expect, it } from 'vitest'
import type { Account } from '../types/koda'
import { createDefaultState, fillIn, isAppState } from '../state/storage'
import { applyNews } from '../live/liveRound'
import { createAccount, openPositions } from './account'
import { cancelOrder, MAX_ORDERS, ordersOf, placeOrder } from './orders'

const NOW = '2026-12-25T12:00:00.000Z'
const TARGETS = { takeProfitPct: 50, stopLossPct: 20 }

const quote = (priceUsd: number) => ({
  symbol: 'bonk',
  priceUsd,
  liquidityUsd: null,
  marketCapUsd: null,
})
const start = (): Account => ({
  ...createAccount(),
  coins: { mint: { ...quote(10), trail: [10] } },
})
const ask = (account: Account, id = 'a', sizeUsd = 100, dropPct = 10) =>
  placeOrder(account, { id, coinId: 'mint', sizeUsd, dropPct }, TARGETS, NOW)
const round = (account: Account, price: number, now = NOW) =>
  applyNews(
    account,
    { trades: [], cursors: {}, quotes: { mint: quote(price) } },
    now,
  )

it('waits above the price and buys once at or below it', () => {
  const waiting = round(ask(start()), 9.5)
  expect(ordersOf(waiting)).toHaveLength(1)
  expect(waiting.coins.mint).toBeDefined()
  expect(waiting.cashUsd).toBe(1_000)

  const bought = round(waiting, 9)
  expect(ordersOf(bought)).toEqual([])
  expect(openPositions(bought)).toMatchObject([
    { id: 'a', sizeUsd: 100, takeProfitPct: 50 },
  ])
  expect(bought.cashUsd).toBe(900)
  expect(openPositions(round(bought, 9))).toHaveLength(1)
})

it('keeps waiting without enough cash, and ends after a week', () => {
  const poor = { ...ask(start()), cashUsd: 50 }
  expect(ordersOf(round(poor, 5))).toHaveLength(1)
  const later = '2027-01-02T12:00:00.000Z'
  const ended = round(ask(start()), 5, later)
  expect(ordersOf(ended)).toEqual([])
  expect(openPositions(ended)).toEqual([])
})

it('never fills an order with real money', () => {
  const news = { trades: [], cursors: {}, quotes: { mint: quote(5) } }
  const after = applyNews(ask(start()), news, NOW, { mostUsd: 5 })
  expect(openPositions(after)).toEqual([])
})

it('refuses strange orders, too many orders, and can cancel', () => {
  expect(ordersOf(ask(start(), 'a', 100, 0))).toEqual([])
  expect(ordersOf(ask(start(), 'a', 100, 100))).toEqual([])
  expect(ordersOf(ask(start(), 'a', 5_000))).toEqual([])
  let full = start()
  for (let i = 0; i <= MAX_ORDERS; i += 1) full = ask(full, `o${i}`, 5)
  expect(ordersOf(full)).toHaveLength(MAX_ORDERS)
  expect(ordersOf(cancelOrder(full, 'o3'))).toHaveLength(MAX_ORDERS - 1)
})

it('is saved, and older data without orders still loads', () => {
  const state = createDefaultState()
  expect(isAppState(fillIn(state))).toBe(true)
  const withOrder = { ...state, practice: ask(start()) }
  expect(isAppState(JSON.parse(JSON.stringify(withOrder)))).toBe(true)
  const broken = {
    ...state,
    practice: { ...start(), orders: [{ id: 'a', sizeUsd: -1 }] },
  }
  expect(isAppState(broken)).toBe(false)
})
