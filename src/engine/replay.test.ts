import { describe, expect, it } from 'vitest'
import { buyCoin, createAccount, resultOf, sellPosition, sellShare } from './account'
import { fitBars, ownRounds, replayRound, testPlan, walk } from './replay'
import type { PriceBar } from './replay'
import { makeReport } from './report'
import type { PastTrade, Round } from './report'

const START = Date.parse('2026-01-02T12:00:00.000Z')
const none = { takeProfitPct: 0, stopLossPct: 0 }

const bar = (minute: number, open: number, high: number, low: number, close: number): PriceBar => ({
  at: START / 1000 + minute * 60,
  open,
  high,
  low,
  close,
})

/** A trade at a price of 1, with sales of [minute, price, share]. */
function roundOf(...sales: [number, number, number][]): Round {
  const at = (minute: number) => new Date(START + minute * 60_000).toISOString()
  let left = 100
  const trades: PastTrade[] = [
    { side: 'buy', mint: 'a', symbol: 'a', tokenAmount: 100, paidUsd: 100, at: at(0) },
    ...sales.map(([minute, price, share]): PastTrade => {
      const tokenAmount = left * share
      left -= tokenAmount
      return {
        side: 'sell',
        mint: 'a',
        symbol: 'a',
        tokenAmount,
        paidUsd: tokenAmount * price,
        share,
        at: at(minute),
      }
    }),
  ]
  return makeReport(trades, {}, 50).rounds[0]
}

const first = bar(0, 1, 1, 1, 1)

describe('playing an old trade again', () => {
  it('agrees with the report when there are no targets', () => {
    const round = roundOf([2, 1.5, 0.5], [4, 3, 1])
    const bars = [first, bar(2, 1.4, 1.6, 1.4, 1.6), bar(4, 2.9, 3.1, 2.8, 3)]
    expect(replayRound({ round, bars }, none)).toBeCloseTo(round.copyPct, 6)
  })

  it('sells near the stop, before the trader did', () => {
    const round = roundOf([3, 0.1, 1])
    const bars = [first, bar(1, 1, 1, 0.4, 0.4), bar(3, 0.1, 0.1, 0.1, 0.1)]
    const result = replayRound({ round, bars }, { ...none, stopLossPct: 25 })
    expect(result).toBeLessThanOrEqual(-25)
    expect(result).toBeGreaterThan(-28)
    expect(replayRound({ round, bars }, none)).toBeLessThan(-90)
  })

  it('cannot sell at a stop that the price jumped over', () => {
    const round = roundOf([5, 0.1, 1])
    const bars = [first, bar(1, 0.3, 0.3, 0.3, 0.3), bar(5, 0.1, 0.1, 0.1, 0.1)]
    expect(replayRound({ round, bars }, { ...none, stopLossPct: 25 })).toBeCloseTo(
      (0.3 * (0.99 / 1.01) - 1) * 100,
      6,
    )
  })

  it('counts the loss when one bar reached both targets', () => {
    const round = roundOf([5, 1, 1])
    const bars = [first, bar(1, 1, 3, 0.4, 1), bar(5, 1, 1, 1, 1)]
    const plan = { takeProfitPct: 50, stopLossPct: 25 }
    expect(replayRound({ round, bars }, plan)).toBeLessThan(-24)
  })

  it('ignores prices after they sold, and before they bought', () => {
    const round = roundOf([1, 1.2, 1])
    const wild = [bar(0, 1, 9, 0.1, 1), bar(1, 1, 9, 0.1, 0.1)]
    const plan = { takeProfitPct: 100, stopLossPct: 25 }
    expect(replayRound({ round, bars: wild }, plan)).toBeCloseTo(round.copyPct, 6)
  })

  it('knows the time limit, the trailing stop and the half', () => {
    const round = roundOf([60, 1, 1])
    const bars = [
      first,
      bar(10, 1, 2, 1, 2),
      bar(20, 2, 2, 1.5, 1.5),
      bar(30, 1.5, 1.5, 1, 1),
      bar(60, 1, 1, 1, 1),
    ]
    const play = (more: object) => replayRound({ round, bars }, { ...none, ...more })
    expect(play({ maxMinutes: 20 })).toBeCloseTo((2 * (0.99 / 1.01) - 1) * 100, 6)
    expect(play({ trailPct: 20 })).toBeGreaterThan(50)
    expect(play({ trailPct: 20 })).toBeLessThan(58)
    const half = play({ takeProfitPct: 50, sellHalf: true })
    expect(half).toBeGreaterThan(22)
    expect(half).toBeLessThan(28)
  })

  it('adds the trades of a plan up', () => {
    const rounds = [
      { round: roundOf([1, 2, 1]), bars: [first, bar(1, 2, 2, 2, 2)] },
      { round: roundOf([1, 0.5, 1]), bars: [first, bar(1, 0.5, 0.5, 0.5, 0.5)] },
    ]
    const { each, won, totalUsd } = testPlan(rounds, none, 50)
    expect(won).toBe(1)
    expect(totalUsd).toBeCloseTo((each[0] + each[1]) / 2, 6)
  })
})

it('takes only a chart that fits to the trade', () => {
  const round = roundOf([1, 2, 1])
  const early = bar(-5, 1, 1, 1, 1)
  expect(fitBars(round, [early, first, bar(1, 1, 1, 1, 1)])).toHaveLength(2)
  // No trade in that minute, so the bar before it still has the last price.
  expect(fitBars(round, [early, bar(1, 1, 1, 1, 1)])).toHaveLength(2)
  expect(fitBars(round, [bar(1, 1, 1, 1, 1)])).toBeNull()
  expect(fitBars(round, [bar(0, 5, 6, 4, 5)])).toBeNull()
  expect(fitBars(round, [bar(0, 0, 0, 0, 0)])).toBeNull()
})

it('walks in small steps and ends exactly there', () => {
  const steps = walk(1, 0.5)
  expect(steps.at(-1)).toBe(0.5)
  expect(steps.length).toBeGreaterThan(30)
  expect(walk(1, 1)).toEqual([1])
  expect(walk(1e-9, 1e9)).toHaveLength(200)
})

describe('your own trades', () => {
  const time = (minute: number) => new Date(START + minute * 60_000).toISOString()
  const at = (priceUsd: number, account = createAccount()) => ({
    ...account,
    coins: {
      a: { symbol: 'a', priceUsd, liquidityUsd: null, marketCapUsd: null, trail: [] },
    },
  })

  it('come out as they really did when nothing changes', () => {
    let account = buyCoin(at(1), 't', 'a', 100, none, time(0))
    account = sellShare(at(3, account), 't', 0.5, time(2), 'you sold it')
    account = sellShare(at(0.5, account), 't', 0.5, time(3), 'you sold it')
    account = sellPosition(at(2, account), 't', time(5), 'you sold it')
    const real = account.positions.reduce((sum, item) => sum + resultOf(item)!, 0)
    const [round, ...others] = ownRounds(account.positions)
    expect(others).toEqual([])
    expect(round.sales.map((sale) => sale.share)).toEqual([0.5, 0.5, 1])
    const bars = [first, bar(2, 3, 3, 3, 3), bar(3, 0.5, 0.5, 0.5, 0.5), bar(5, 2, 2, 2, 2)]
    // The trade was $100, so dollars and percent are the same number.
    expect(replayRound({ round, bars }, none)).toBeCloseTo(real, 6)
  })

  it('leave out what is still open, also when a part was sold', () => {
    const open = buyCoin(at(1), 't', 'a', 100, none, time(0))
    expect(ownRounds(open.positions)).toEqual([])
    const half = sellShare(open, 't', 0.5, time(1), 'you sold it')
    expect(ownRounds(half.positions)).toEqual([])
  })

  it('can end at nothing when the coin died', () => {
    const open = buyCoin(at(1), 't', 'a', 100, none, time(0))
    const dead = sellPosition(at(0, open), 't', time(5), 'gone')
    const [round] = ownRounds(dead.positions)
    const bars = [first, bar(5, 0.5, 0.5, 0.001, 0.001)]
    expect(replayRound({ round, bars }, none)).toBeLessThan(-99)
  })
})
