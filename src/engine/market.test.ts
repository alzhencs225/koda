import { describe, expect, it } from 'vitest'
import type { Account, Follow } from '../types/koda'
import {
  applyTargets,
  buyCoin,
  createAccount,
  losingStreak,
  openPositions,
  resultWith,
  saveFollow,
  sellPosition,
  sellShare,
  traderBought,
  writeOff,
} from './account'
import { fillOrders, ordersOf, placeOrder } from './orders'
import { RULE_PRESETS } from './rules'

const NOW = '2026-01-02T12:00:00.000Z'
const NO_TARGETS = { takeProfitPct: 0, stopLossPct: 0 }
const wideOpen = RULE_PRESETS.find(({ name }) => name === 'wide open')!.rules

const who: Follow = {
  id: 'someone',
  name: 'someone',
  active: true,
  sizeMode: 'fixed',
  sizeUsd: 100,
  sizePct: 5,
  exitMode: 'mirror',
  takeProfitPct: 0,
  stopLossPct: 0,
}

function at(
  account: Account,
  priceUsd: number,
  liquidityUsd: number | null = null,
): Account {
  const coin = { symbol: 'a', priceUsd, liquidityUsd, marketCapUsd: 1e6, trail: [] }
  return { ...account, coins: { a: coin } }
}

const open = (): Account => ({ ...createAccount(), rules: wideOpen })
const copy = (account: Account, id = '1', follow = who, soldAgain = false) =>
  traderBought(
    saveFollow(account, follow),
    follow,
    { id, coinId: 'a', traderBuyUsd: 500, traderPriceUsd: null, soldAgain },
    NOW,
  )

/** What a round trip at the same price leaves of $100. */
function roundTrip(liquidityUsd: number | null) {
  const bought = buyCoin(at(open(), 1, liquidityUsd), 'x', 'a', 100, NO_TARGETS, NOW)
  return sellPosition(bought, 'x', NOW, 'sold').cashUsd - 900
}

describe('your own push on the price', () => {
  it('costs nearly nothing in a big market and a lot in a small one', () => {
    expect(roundTrip(null)).toBeCloseTo(98.02, 2)
    expect(roundTrip(10_000_000)).toBeCloseTo(98.02, 1)
    expect(roundTrip(20_000)).toBeLessThan(97)
    expect(roundTrip(2_000)).toBeLessThan(83)
  })

  it('never pays out more than the market holds', () => {
    const bought = buyCoin(at(open(), 1, 1e9), 'x', 'a', 100, NO_TARGETS, NOW)
    const pumped = sellPosition(at(bought, 1_000, 5_000), 'x', NOW, 'sold')
    expect(pumped.cashUsd - 900).toBeLessThan(2_500)
  })

  it('pays nothing once the market is empty', () => {
    const bought = buyCoin(at(open(), 1, 50_000), 'x', 'a', 100, NO_TARGETS, NOW)
    const gone = sellPosition(at(bought, 1, 0), 'x', NOW, 'sold')
    expect(gone.cashUsd).toBe(900)
    expect(gone.positions[0].exitPriceUsd).toBe(0)
  })
})

describe('an empty market', () => {
  it('is never bought into, not even with every rule off', () => {
    const skipped = copy(at(open(), 1, 20))
    expect(skipped.positions).toEqual([])
    expect(skipped.activity[0].reasons.map(({ topic }) => topic)).toContain(
      'empty market',
    )
    const mine = at(open(), 1, 20)
    expect(buyCoin(mine, 'x', 'a', 10, NO_TARGETS, NOW)).toBe(mine)
  })

  it('leaves an order waiting', () => {
    const order = { id: 'o', coinId: 'a', sizeUsd: 50, dropPct: 10 }
    const placed = placeOrder(at(open(), 1), order, NO_TARGETS, NOW)
    expect(ordersOf(fillOrders(at(placed, 0.5, 0), NOW))).toHaveLength(1)
    expect(ordersOf(fillOrders(at(placed, 0.5), NOW))).toHaveLength(0)
  })
})

describe('copying', () => {
  it('skips a coin they already sold again', () => {
    const skipped = copy(at(open(), 1), '1', who, true)
    expect(skipped.positions).toEqual([])
    expect(skipped.activity[0].reasons[0].topic).toBe('already sold')
  })

  it('never makes the same copy twice, even when the list has moved on', () => {
    const once = { ...copy(at(open(), 1)), activity: [] }
    expect(copy(once).positions).toHaveLength(1)
  })

  it('stops with a trader who cost you too much', () => {
    const careful = { ...who, maxLossUsd: 40 }
    let account = copy(at(open(), 1), '1', careful)
    account = sellPosition(at(account, 0.5), '1', NOW, 'sold')
    expect(resultWith(account, who.id)).toBeLessThan(-40)
    const stopped = copy(at(account, 1), '2', careful)
    expect(stopped.activity[0].reasons[0].topic).toBe('lost enough with them')
    expect(openPositions(copy(at(account, 1), '2', who))).toHaveLength(1)
  })

  it('counts open losses with them too', () => {
    const careful = { ...who, maxLossUsd: 40 }
    const falling = at(copy(at(open(), 1), '1', careful), 0.5)
    expect(openPositions(copy(falling, '2', careful))).toHaveLength(1)
  })
})

describe('a trade sold in parts', () => {
  it('counts as one losing trade', () => {
    let account = at(buyCoin(at(open(), 1), 'x', 'a', 100, NO_TARGETS, NOW), 0.5)
    account = sellShare(account, 'x', 0.3, NOW, 'part')
    account = sellShare(account, 'x', 0.3, NOW, 'part')
    account = sellPosition(account, 'x', NOW, 'rest')
    expect(account.positions).toHaveLength(3)
    expect(losingStreak(account, NOW)).toBe(1)
  })

  it('gives every part its own name, also when old parts are gone', () => {
    let account = at(buyCoin(at(open(), 1), 'x', 'a', 100, NO_TARGETS, NOW), 1)
    account = sellShare(account, 'x', 0.2, NOW, 'part')
    account = sellShare(account, 'x', 0.2, NOW, 'part')
    account = {
      ...account,
      positions: account.positions.filter(({ id }) => id !== 'x~1'),
    }
    account = sellShare(account, 'x', 0.2, NOW, 'part')
    expect(account.positions.map(({ id }) => id).sort()).toEqual(['x', 'x~2', 'x~3'])
  })
})

it('closes a coin without a price for nothing, and only once', () => {
  const bought = buyCoin(at(open(), 1), 'x', 'a', 100, NO_TARGETS, NOW)
  const lost = writeOff({ ...bought, coins: {} }, 'x', NOW)
  expect(lost.cashUsd).toBe(900)
  expect(lost.activity[0].resultUsd).toBe(-100)
  expect(lost.coins).toEqual({})
  expect(writeOff(lost, 'x', NOW)).toBe(lost)
})

it('measures a trailing stop from the price when you bought', () => {
  const bought = copy(at(open(), 1), '1', { ...who, trailPct: 20 })
  expect(openPositions(applyTargets(at(bought, 0.7), NOW))).toEqual([])
})
