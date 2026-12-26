import { describe, expect, it } from 'vitest'
import { makeReport } from './report'
import type { PastTrade } from './report'

const at = (minute: number) =>
  new Date(Date.parse('2026-01-02T12:00:00.000Z') + minute * 60_000).toISOString()

function trade(
  side: PastTrade['side'],
  mint: string,
  tokenAmount: number,
  paidUsd: number | null,
  minute: number,
  share?: number,
): PastTrade {
  return { side, mint, symbol: mint, tokenAmount, paidUsd, share, at: at(minute) }
}

describe('a report', () => {
  it('counts a finished coin, and what a copy would have made', () => {
    const report = makeReport(
      [trade('sell', 'a', 100, 200, 30, 1), trade('buy', 'a', 100, 100, 0)],
      {},
      50,
    )
    expect(report).toMatchObject({ finished: 1, won: 1, profitUsd: 100 })
    expect(report.holdMinutes).toBe(30)
    // Double the price, minus 1% on the way in and on the way out.
    expect(report.copyUsd).toBeCloseTo(50 * ((2 * 0.99) / 1.01 - 1), 6)
  })

  it('counts coins they still hold, and a coin without a price as lost', () => {
    const trades = [
      trade('buy', 'held', 10, 100, 0),
      trade('buy', 'dead', 10, 100, 1),
    ]
    const report = makeReport(trades, { held: 5 }, 50)
    expect(report.finished).toBe(0)
    expect(report.openUsd).toBe(-150)
    expect(report.rounds.find((r) => r.mint === 'dead')?.copyPct).toBe(-100)
  })

  it('ignores sales of coins it never saw them buy', () => {
    const report = makeReport([trade('sell', 'a', 5, 900, 0, 1)], {}, 50)
    expect(report.rounds).toEqual([])
    expect(report.copyUsd).toBe(0)
  })

  it('does not invent a result for swaps without money', () => {
    const swaps = [trade('buy', 'a', 5, null, 0), trade('sell', 'a', 5, 90, 1, 1)]
    expect(makeReport(swaps, {}, 50).rounds).toEqual([])
  })

  it('follows partial sales with the same shares', () => {
    const trades = [
      trade('buy', 'a', 100, 100, 0),
      trade('sell', 'a', 50, 150, 5, 0.5),
      trade('sell', 'a', 50, 50, 9, 1),
    ]
    const { copyUsd } = makeReport(trades, {}, 100)
    expect(copyUsd).toBeCloseTo(100 * ((2 * 0.99) / 1.01 - 1), 6)
  })

  it('counts a coin twice when they went back into it', () => {
    const trades = [
      trade('buy', 'a', 100, 100, 0),
      trade('sell', 'a', 100, 200, 5, 1),
      trade('buy', 'a', 100, 400, 60),
      trade('sell', 'a', 100, 200, 65, 1),
    ]
    const report = makeReport(trades, {}, 100)
    expect(report).toMatchObject({ finished: 2, won: 1, holdMinutes: 5 })
    const [second, first] = report.rounds
    expect(first.copyPct).toBeGreaterThan(90)
    expect(second.copyPct).toBeLessThan(-50)
    expect(report.profitUsd).toBeCloseTo(-100)
  })

  it('keeps one round while a copy would still hold some', () => {
    const trades = [
      trade('buy', 'a', 100, 100, 0),
      // They had many more, so your copy sells only a tenth.
      trade('sell', 'a', 100, 100, 5, 0.1),
      trade('buy', 'a', 100, 100, 9),
    ]
    expect(makeReport(trades, { a: 1 }, 50).rounds).toHaveLength(1)
  })

  it('warns about traders that a copy cannot keep up with', () => {
    const trades = Array.from({ length: 10 }, (_, i) => [
      trade('buy', `c${i}`, 10, 10, i * 60),
      trade('sell', `c${i}`, 10, 10.1, i * 60 + 1, 1),
    ]).flat()
    const report = makeReport(trades, {}, 50)
    expect(report.verdict).toBe('has warnings')
    expect(report.warnings.join()).toContain('a copy lands too late')
    expect(report.warnings.join()).toContain('copies of these trades lost')
  })

  it('says so when there is too little to judge', () => {
    expect(makeReport([], {}, 50)).toMatchObject({
      verdict: 'too little to judge',
      tradesPerDay: 0,
      copyUsd: 0,
    })
  })
})
