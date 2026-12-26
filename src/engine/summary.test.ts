import { describe, expect, it } from 'vitest'
import type { Position } from '../types/koda'
import { finishedTrades } from './account'
import { resultsByDay, summarize } from './summary'

// Local times, because days are counted on the clock of the person looking.
const at = (day: number, hour = 12) => new Date(2026, 0, day, hour).toISOString()
const NOW = at(10)

/** A trade of $100 that ended with this result. */
const trade = (id: string, resultUsd: number, closed: string): Position => ({
  id,
  followId: 'a',
  traderName: 'a',
  coinId: 'c',
  symbol: 'c',
  openedAt: new Date(Date.parse(closed) - 30 * 60_000).toISOString(),
  sizeUsd: 100,
  entryPriceUsd: 1,
  exitPriceUsd: 1 + resultUsd / 100,
  closedAt: closed,
})

const some = [
  trade('1', 50, at(2)),
  trade('2', 30, at(8)),
  trade('3', -20, at(9)),
  trade('4', -25, at(9, 13)),
  trade('5', 10, at(10, 9)),
]

describe('your numbers', () => {
  it('adds up everything', () => {
    const all = summarize(some, NOW, null)
    expect(all).toMatchObject({ trades: 5, won: 3, holdMinutes: 30 })
    expect(all.averageWin).toBeCloseTo(30)
    expect(all.resultUsd).toBeCloseTo(45)
    expect(all.averageLoss).toBeCloseTo(-22.5)
    expect(all.wonPerLost).toBeCloseTo(2)
    expect(all.worstFall).toBeCloseTo(45)
  })

  it('looks only at the days you ask for', () => {
    expect(summarize(some, NOW, 7).trades).toBe(4)
    expect(summarize(some, NOW, 1)).toMatchObject({ trades: 3, won: 1 })
  })

  it('says so when there is nothing to compare', () => {
    expect(summarize([], NOW, 7)).toMatchObject({
      trades: 0,
      averageWin: null,
      wonPerLost: null,
      worstFall: 0,
      holdMinutes: null,
    })
    expect(summarize([some[0]], NOW, null).wonPerLost).toBeNull()
  })

  it('counts a trade sold in parts once, with one result', () => {
    const parts = [trade('x', -10, at(9)), trade('x~1', 30, at(8))]
    expect(finishedTrades(parts)).toHaveLength(1)
    expect(summarize(parts, NOW, null)).toMatchObject({ trades: 1, won: 1 })
  })

  it('puts every result on its own day, and keeps the empty ones', () => {
    const days = resultsByDay(some, NOW, 7)
    expect(days.map((day) => Math.round(day.resultUsd))).toEqual([
      0, 0, 0, 0, 30, -45, 10,
    ])
    expect(days.map((day) => day.trades)).toEqual([0, 0, 0, 0, 1, 2, 1])
  })
})
