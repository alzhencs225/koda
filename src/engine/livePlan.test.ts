import { expect, it } from 'vitest'
import type { Account } from '../types/koda'
import { buyCoin, createAccount, openPositions } from './account'
import { createLiveAccount, dropPlan, syncLive, upgradeMarket } from './livePlan'
import { NOT_ASKED } from './realPlan'
import type { RealBook, RealStatus, RealTrade } from './realPlan'

const at = (seconds: number) =>
  new Date(Date.UTC(2026, 11, 25, 12, 0, seconds)).toISOString()
const none = { takeProfitPct: 0, stopLossPct: 0 }

function planned(): Account {
  const coin = {
    symbol: 'bonk',
    priceUsd: 1,
    liquidityUsd: null,
    marketCapUsd: null,
    trail: [1],
  }
  const start = { ...createLiveAccount(), cashUsd: 100, coins: { mint: coin } }
  return buyCoin(start, 'a', 'mint', 10, none, at(0))
}

const book = (status?: RealStatus, ...more: RealTrade[]): RealBook => ({
  agreed: true,
  maxTradeUsd: 5,
  maxDayUsd: 20,
  trades: status
    ? [
        ...more,
        {
          id: 'real-a',
          at: at(1),
          side: 'buy',
          wallet: 'me',
          mint: 'mint',
          symbol: 'bonk',
          usd: 5,
          status,
          positionId: 'a',
        },
      ]
    : more,
})

it('starts live without any pretend money', () => {
  expect(createLiveAccount().cashUsd).toBe(0)
  expect(syncLive(createLiveAccount(), book(), 42, at(0)).cashUsd).toBe(42)
})

it('keeps money aside for buys that are still waiting', () => {
  expect(syncLive(planned(), book(), 100, at(5)).cashUsd).toBe(90)
  expect(syncLive(planned(), book('asking'), 100, at(5)).cashUsd).toBe(95)
  // Done means the wallet already paid.
  expect(syncLive(planned(), book('done'), 95, at(5)).cashUsd).toBe(95)
})

it('forgets buys that you refused, that failed or that came too late', () => {
  for (const [trades, seconds] of [
    [book('declined'), 5],
    [book('failed'), 5],
    [book(), 200],
  ] as const) {
    const next = syncLive(planned(), trades, 100, at(seconds))
    expect(next.positions).toEqual([])
    expect(next.activity[0].outcome).toBe('skipped')
  }
  // It may have gone through, so it stays.
  expect(openPositions(syncLive(planned(), book('unsure'), 100, at(200)))).toHaveLength(1)
})

it('keeps a buy that koda is still preparing', () => {
  const trades = book('failed')
  trades.trades[0].note = NOT_ASKED
  const next = syncLive(planned(), trades, 100, at(5))
  expect(openPositions(next)).toHaveLength(1)
  expect(next.cashUsd).toBe(90)
  // The page closed in the middle, so it never happened.
  expect(syncLive(planned(), trades, 100, at(200)).positions).toEqual([])
})

it('uses the real size, and closes what you sold', () => {
  const held = syncLive(planned(), book('done'), 95, at(5))
  expect(held.positions[0].sizeUsd).toBe(5)
  const sale: RealTrade = {
    id: 'real-b',
    at: at(9),
    side: 'sell',
    wallet: 'me',
    mint: 'mint',
    symbol: 'bonk',
    usd: 0,
    status: 'done',
    buyId: 'real-a',
  }
  expect(openPositions(syncLive(held, book('done', sale), 99, at(10)))).toEqual([])
  expect(dropPlan(held, 'nothing', 'why')).toBe(held)
})

it('turns old paper money into practice, exactly once', () => {
  const paper = { ...createAccount(), cashUsd: 777 }
  const old = {
    version: 4,
    mode: 'live' as const,
    rpcUrl: '',
    practice: createAccount(),
    live: paper,
  }
  const next = upgradeMarket(old)
  expect(next.practice).toBe(paper)
  expect(next.live.cashUsd).toBe(0)
  expect(next.mode).toBe('practice')
  expect(upgradeMarket(next)).toBe(next)
})
