import { afterEach, expect, it, vi } from 'vitest'
import { buyCoin, firstFollow, saveFollow, sellShare, totalValue } from '../engine/account'
import { placeOrder } from '../engine/orders'
import { realHoldings, tradesToShow } from '../engine/realPlan'
import { resultsByDay, summarize } from '../engine/summary'
import { ringAlerts, setPriceAlert, toggleWatch } from '../engine/watchlist'
import { applyNews } from '../live/liveRound'
import type { AppState } from '../types/koda'
import { readBackup } from './backup'
import { readBook } from './realBook'
import { readSetup } from './setup'
import { createDefaultState, loadState, STORAGE_KEY } from './storage'
import { vault } from './vault'

// Puts junk in every place of the saved data, one at a time. koda may refuse it
// or leave it out, but it must never break or show a number that is no number.

const AT = '2026-12-25T12:00:00.000Z'
const WALLET = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'
const JUNK = [
  null, true, -1, 0, 1e308, '', 'x', '__proto__', '<img src=x>', [], {}, [null],
  { length: 5 }, '2026-13-45', 'constructor',
]

/** Has at least one of everything that koda saves. */
function fullState(): AppState {
  const start = createDefaultState()
  const targets = { takeProfitPct: 50, stopLossPct: 50 }
  const coin = { symbol: 'bonk', priceUsd: 2, liquidityUsd: 90_000, marketCapUsd: 1e6, trail: [1, 2] }
  let account = saveFollow({ ...start.practice, coins: { bonk: coin } }, firstFollow(WALLET, 'one', 50))
  account = buyCoin(account, 'a', 'bonk', 100, targets, AT)
  account = sellShare(account, 'a', 0.5, AT, 'you sold')
  account = placeOrder(account, { id: 'o', coinId: 'bonk', sizeUsd: 20, dropPct: 10 }, targets, AT)
  account = {
    ...account,
    history: [{ at: AT, valueUsd: 1_000 }],
    holdings: [{ followId: WALLET, coinId: 'bonk' }],
    sightings: [{ followId: WALLET, coinId: 'bonk', at: AT }],
    cursors: { [WALLET]: 'sig' },
  }
  const watched = toggleWatch({ ...start, practice: account }, { id: 'bonk', symbol: 'bonk', priceUsd: 2 }, AT)
  const { rules, neverBuy } = account
  return {
    ...setPriceAlert(watched, 'bonk', { aboveUsd: 3, belowUsd: 1 }),
    ruleSets: [{ name: 'mine', rules, neverBuy }],
  }
}

type Path = (string | number)[]
const pathsOf = (value: unknown, path: Path = []): Path[] =>
  typeof value === 'object' && value !== null
    ? [path, ...Object.entries(value).flatMap(([key, item]) => pathsOf(item, [...path, key]))]
    : [path]

/** A copy with something else in one place. */
function withJunk(value: unknown, path: Path, junk: unknown): unknown {
  if (path.length === 0) return junk
  const [key, ...rest] = path
  const copy = (Array.isArray(value) ? [...value] : { ...(value as object) }) as Record<string, unknown>
  copy[key] = withJunk(copy[key], rest, junk)
  return copy
}

/** Does what the app does with the data once it is open. */
function use(state: AppState) {
  const { practice } = state
  const quotes = { bonk: { symbol: 'bonk', priceUsd: 0.5, liquidityUsd: 9_000, marketCapUsd: null } }
  const next = applyNews(practice, { trades: [], cursors: {}, quotes }, AT)
  ringAlerts(state, quotes)
  const days = resultsByDay(next.positions, AT, 7)
  const { resultUsd, worstFall } = summarize(next.positions, AT, null)
  return [
    totalValue(practice),
    totalValue(next),
    resultUsd,
    worstFall,
    ...days.map((day) => day.resultUsd),
  ]
}

afterEach(() => vi.restoreAllMocks())

it('opens or refuses damaged data, and never breaks on it', () => {
  const full = fullState()
  const paths = pathsOf(full)
  let text = ''
  vi.spyOn(vault, 'getItem').mockImplementation((name) => (name === STORAGE_KEY ? text : null))
  let opened = 0
  for (const path of paths) {
    for (const junk of JUNK) {
      const place = `${path.join('.')} = ${JSON.stringify(junk)}`
      text = JSON.stringify(withJunk(full, path, junk))
      const { state, damaged } = loadState()
      if (!damaged) opened += 1
      for (const value of use(state)) expect(Number.isNaN(value), place).toBe(false)
      const backup = readBackup(text, '')
      if (backup) use(backup)
    }
  }
  expect(paths.length).toBeGreaterThan(150)
  expect(opened).toBeGreaterThan(100)
})

it('does the same with real trades and codes from friends', () => {
  const book = {
    agreed: true, maxTradeUsd: 5, maxDayUsd: 20,
    trades: [{ id: 'r', at: AT, side: 'buy', wallet: WALLET, mint: WALLET, symbol: 'bonk', usd: 5, status: 'done', positionId: 'p', signature: 's', note: 'n', coins: '5', lamports: -5 }],
  }
  for (const path of pathsOf(book)) {
    for (const junk of JUNK) {
      const read = readBook(JSON.stringify(withJunk(book, path, junk)))
      if (!read) continue
      realHoldings(read).forEach((trade) => BigInt(trade.coins!))
      tradesToShow(read, 8)
      // Nothing odd may raise your limits by itself.
      if (read.agreed) expect(read.trades.every((trade) => trade.usd >= 0)).toBe(true)
    }
  }
  const { rules, neverBuy } = fullState().practice
  const setup = { rules, neverBuy }
  for (const path of pathsOf(setup)) {
    for (const junk of JUNK) {
      const code = `koda1.${btoa(JSON.stringify(withJunk(setup, path, junk)))}`
      expect(() => readSetup(code)).not.toThrow()
    }
  }
})
