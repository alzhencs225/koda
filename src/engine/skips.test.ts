import { expect, it } from 'vitest'
import type { ActivityItem } from '../types/koda'
import { createAccount, firstFollow, traderBought } from './account'
import { lookBack, skippedCoins } from './skips'

const skip = (
  coinId: string,
  priceUsd: number | undefined,
  topics: string[],
  more: Partial<ActivityItem> = {},
): ActivityItem => ({
  id: `buy-${coinId}-${priceUsd}`,
  at: '2026-01-02T12:00:00.000Z',
  outcome: 'skipped',
  traderName: 'anna',
  symbol: coinId,
  amountUsd: 0,
  reasons: topics.map((topic) => ({ topic, text: topic })),
  facts: {
    liquidityUsd: null,
    marketCapUsd: null,
    traderBuyUsd: 5,
    chasePct: null,
    priceUsd,
  },
  coinId,
  ...more,
})
const at = (priceUsd: number, liquidityUsd: number | null = null) => ({
  priceUsd,
  liquidityUsd,
})

it('counts a coin once, from the first time it was skipped', () => {
  const coins = skippedCoins([
    skip('a', 9, ['late']),
    skip('a', 1, ['early', 'early']),
    skip('old', undefined, ['x']),
    skip('bought', 1, ['x'], { outcome: 'copied' }),
  ])
  expect(coins).toEqual([
    { coinId: 'a', symbol: 'a', priceUsd: 1, topics: ['early'] },
  ])
})

it('shows what each rule kept you out of', () => {
  const coins = skippedCoins([
    skip('up', 1, ['small']),
    skip('down', 1, ['small', 'late']),
    skip('dead', 1, ['small']),
    skip('gone', 1, ['late']),
  ])
  const look = lookBack(coins, {
    up: at(100),
    down: at(0.5),
    // The price looks great, but there is no money left to sell against.
    dead: at(50, 1),
  })!
  expect(look.unknown).toBe(1)
  expect(look.all).toMatchObject({ coins: 3, higher: 1 })
  expect(look.byRule.map((rule) => [rule.topic, rule.coins])).toEqual([
    ['small', 3],
    ['late', 1],
  ])
  expect(look.byRule[0].middlePct).toBeCloseTo((0.5 * (0.99 / 1.01) - 1) * 100, 6)
  expect(lookBack(coins, {})).toBeNull()
})

it('gets the price from a buy that koda really skipped', () => {
  const coin = { symbol: 'a', priceUsd: 2, liquidityUsd: 1, marketCapUsd: 1, trail: [] }
  const account = traderBought(
    { ...createAccount(), coins: { a: coin } },
    firstFollow('w', 'anna', 50),
    { id: '1', coinId: 'a', traderBuyUsd: 90, traderPriceUsd: 2 },
    '2026-01-02T12:00:00.000Z',
  )
  expect(skippedCoins(account.activity)).toMatchObject([{ coinId: 'a', priceUsd: 2 }])
})
