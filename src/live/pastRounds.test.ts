import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PastRound } from '../engine/replay'
import type { Round } from '../engine/report'
import { loadPast, MOST_ROUNDS, pickRounds } from './pastRounds'
import { pastPath } from './scan'

const NOW = Date.parse('2026-01-02T12:00:00.000Z')
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()
const mintOf = (letter: string) => letter.repeat(43)

const round = (mint: string, from: number, to: number | null): Round => ({
  mint,
  symbol: 'x',
  paidUsd: 100,
  returnedUsd: 0,
  leftUsd: 0,
  left: to === null ? 1 : 0,
  openedAt: ago(from),
  endedAt: ago(to ?? from),
  entryUsd: 1,
  sales: to === null ? [] : [{ at: ago(to), priceUsd: 1, share: 1 }],
  copyPct: 0,
})

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('asks for the finest bars that still fit in one answer', () => {
  const back = (minutes: number) => pastPath(NOW - minutes * 60_000, NOW)
  expect(back(10)).toBe(
    `minute?aggregate=1&limit=12&before_timestamp=${NOW / 1000 + 60}`,
  )
  expect(back(998)).toContain('aggregate=1&limit=1000')
  expect(back(999)).toContain('aggregate=5&')
  expect(back(60 * 24 * 30)).toContain('hour?aggregate=1&')
  expect(back(60 * 24 * 365)).toContain('hour?aggregate=4&limit=1000')
})

it('leaves out trades that were over in a moment', () => {
  const list = [
    round(mintOf('a'), 5, 4.5),
    round(mintOf('b'), 9, 1),
    round(mintOf('c'), 0.5, null),
    round(mintOf('d'), 9, null),
    // The made-up market has no charts.
    round('bonk', 9, 1),
  ]
  expect(pickRounds(list, NOW).map((item) => item.mint)).toEqual([
    mintOf('b'),
    mintOf('d'),
  ])
  const many = Array.from({ length: 30 }, () => round(mintOf('a'), 9, 1))
  expect(pickRounds(many, NOW)).toHaveLength(MOST_ROUNDS)
})

/** Answers with one market and one chart, unless the service is busy. */
function service(isBusy: (count: number) => boolean) {
  let charts = 0
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('dexscreener')) {
      const address = url.split('/').at(-1)
      return Response.json([{ pairAddress: address, baseToken: { address } }])
    }
    charts += 1
    if (isBusy(charts)) return new Response('', { status: 429 })
    const at = Date.parse(ago(9)) / 1000
    return Response.json({
      data: { attributes: { ohlcv_list: [[at, 1, 1, 1, 1, 5]] } },
    })
  })
  return () => charts
}

const load = async (rounds: Round[], isGone = () => false) => {
  const shares: number[] = []
  let found: PastRound[] = []
  const work = loadPast(rounds, {
    onProgress: (list, share) => {
      found = list
      shares.push(share)
    },
    isGone,
    now: NOW,
  })
  await vi.runAllTimersAsync()
  await work
  return { found, shares }
}

it('rests when the chart service is busy, and goes on after that', async () => {
  const charts = service((count) => count === 2)
  const list = ['A', 'B', 'C'].map((letter) => round(mintOf(letter), 9, 1))
  const { found, shares } = await load(list)
  expect(found).toHaveLength(3)
  expect(shares.at(-1)).toBe(1)
  expect(charts()).toBe(4)
})

it('stops with what it has when the service stays busy', async () => {
  const charts = service((count) => count > 1)
  const list = ['D', 'E', 'F'].map((letter) => round(mintOf(letter), 9, 1))
  expect((await load(list)).found).toHaveLength(1)
  expect(charts()).toBe(5)
})

it('asks for the prices of a finished trade only once', async () => {
  const charts = service(() => false)
  const list = [round(mintOf('H'), 9, 1)]
  await load(list)
  expect((await load(list)).found).toHaveLength(1)
  expect(charts()).toBe(1)
})

it('asks for nothing once you closed it', async () => {
  const charts = service(() => false)
  expect((await load([round(mintOf('G'), 9, 1)], () => true)).found).toEqual([])
  expect(charts()).toBe(0)
})
