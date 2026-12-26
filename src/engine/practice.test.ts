import { describe, expect, it } from 'vitest'
import type { Account, Follow, Position } from '../types/koda'
import {
  COPY_GAP,
  copySize,
  createAccount,
  losingStreak,
  lossToday,
  openPositions,
  removeFollow,
  resultOf,
  saveFollow,
  sellPosition,
  traderBought,
  traderSold,
} from './account'
import { practiceStep } from './practice'
import { checkCoinRules, checkRange, DEFAULT_RULES } from './rules'

const NOW = '2026-01-02T12:00:00.000Z'

const OTIS: Follow = {
  id: 'sample-otis',
  name: 'otis',
  active: true,
  sizeMode: 'fixed',
  sizeUsd: 50,
  sizePct: 5,
  exitMode: 'mirror',
  takeProfitPct: 0,
  stopLossPct: 0,
}

function start(follow: Partial<Follow> = {}): Account {
  return saveFollow(createAccount(), { ...OTIS, ...follow })
}

function run(account: Account, steps: number): Account {
  let next = account
  for (let i = 0; i < steps; i += 1) next = practiceStep(next, NOW)
  return next
}

function multiplyPrice(account: Account, coinId: string, by: number): Account {
  const coin = account.coins[coinId]
  const changed = { ...coin, priceUsd: coin.priceUsd * by }
  return { ...account, coins: { ...account.coins, [coinId]: changed } }
}

const texts = (account: Account) =>
  account.activity.flatMap((item) => item.reasons.map((reason) => reason.text))

describe('coin rules', () => {
  const facts = {
    liquidityUsd: 8_000,
    marketCapUsd: 19_000,
    traderBuyUsd: 5,
    chasePct: 1,
  }

  it('collects every reason with real numbers', () => {
    expect(checkCoinRules(facts, DEFAULT_RULES).map((r) => r.text)).toEqual([
      'liquidity is $8k, under your $20k minimum',
      'total value is $19k, under your $50k minimum',
      'their buy is $5, under your $25 minimum',
    ])
  })

  it('ignores rules that are off', () => {
    const off = { on: false, amount: 1_000_000 }
    const rules = {
      ...DEFAULT_RULES,
      minLiquidity: off,
      minMarketCap: off,
      minTraderBuy: off,
    }
    expect(checkCoinRules(facts, rules)).toEqual([])
  })

  it('skips when a number it needs is unknown', () => {
    const unknown = { ...facts, liquidityUsd: null, marketCapUsd: 90_000 }
    expect(checkCoinRules(unknown, DEFAULT_RULES)[0].text).toBe(
      'liquidity is unknown right now',
    )
  })

  it('skips when the price ran away', () => {
    const good = { ...facts, liquidityUsd: 90_000, marketCapUsd: 90_000 }
    const late = { ...good, traderBuyUsd: 90, chasePct: 31.2 }
    expect(checkCoinRules(late, DEFAULT_RULES).map((r) => r.text)).toEqual([
      'the price already ran up 32%, over your 20% limit',
    ])
    expect(checkCoinRules({ ...late, chasePct: -5 }, DEFAULT_RULES)).toEqual([])
  })

  it('spots an impossible range only when both ends are on', () => {
    const maxMarketCap = { on: true, amount: 10_000 }
    expect(checkRange({ ...DEFAULT_RULES, maxMarketCap })).not.toBeNull()
    expect(checkRange(DEFAULT_RULES)).toBeNull()
  })
})

describe('practice autopilot', () => {
  it('starts with one copy and one skip', () => {
    const account = run(start(), 2)
    expect(account.activity.map((item) => item.outcome)).toEqual([
      'skipped',
      'copied',
    ])
    expect(account.cashUsd).toBe(950)
  })

  it('does nothing without anyone to copy', () => {
    const account = run(createAccount(), 20)
    expect(account.activity).toEqual([])
    expect(account.cashUsd).toBe(1_000)
  })

  it('gives the same demo every time', () => {
    expect(run(start(), 60)).toEqual(run(start(), 60))
  })

  it('always keeps cash equal to the start plus every result', () => {
    const account = run(start(), 400)
    const results = account.positions.reduce(
      (sum, item) => sum + (resultOf(item) ?? -item.sizeUsd),
      0,
    )
    expect(account.cashUsd).toBeCloseTo(1_000 + results, 6)
  })

  it('never passes the limit for open trades', () => {
    let account = start({ exitMode: 'manual' })
    for (let i = 0; i < 100; i += 1) {
      account = practiceStep(account, NOW)
      expect(openPositions(account).length * 50).toBeLessThanOrEqual(500)
    }
  })

  it('sells when the trader sells, unless you chose to decide', () => {
    expect(texts(run(start(), 40))).toContain('otis sold')
    const manual = run(start({ exitMode: 'manual' }), 40)
    expect(manual.activity.some((item) => item.outcome === 'sold')).toBe(false)
  })

  it('stops buying from a paused trader but still sells', () => {
    const before = run(start(), 3)
    const after = run(saveFollow(before, { ...OTIS, active: false }), 60)
    expect(after.positions).toHaveLength(before.positions.length)
    expect(openPositions(after)).toHaveLength(0)
  })

  it('takes profit and stops losses', () => {
    const opened = run(start({ takeProfitPct: 50, stopLossPct: 50 }), 1)
    const up = practiceStep(multiplyPrice(opened, 'biscuit', 4), NOW)
    expect(texts(up)).toContain('reached your +50% take profit')
    const down = practiceStep(multiplyPrice(opened, 'biscuit', 0.1), NOW)
    expect(texts(down)).toContain('reached your -50% stop loss')
  })

  it('stops buying at the daily loss limit', () => {
    let account = run(start({ sizeUsd: 300, exitMode: 'manual' }), 1)
    account = multiplyPrice(account, 'biscuit', 0.01)
    account = sellPosition(account, account.positions[0].id, NOW, 'test')
    expect(lossToday(account, NOW)).toBeGreaterThan(200)
    expect(run(account, 30).positions).toHaveLength(1)
    // The limit only looks at the last 24 hours.
    expect(lossToday(account, '2026-01-04T12:00:00.000Z')).toBe(0)
  })
})

describe('selling', () => {
  it('charges the copy gap both ways, and only once', () => {
    const opened = run(start(), 1)
    const { id } = opened.positions[0]
    const sold = sellPosition(opened, id, NOW, 'you sold')
    const returned = 50 * ((1 - COPY_GAP) / (1 + COPY_GAP))
    // Your own trade moves the price a little too, but not by much.
    expect(sold.cashUsd).toBeLessThan(950 + returned)
    expect(sold.cashUsd).toBeGreaterThan(950 + returned - 0.2)
    expect(sellPosition(sold, id, NOW, 'you sold')).toBe(sold)
  })

  it('keeps positions after you stop copying someone', () => {
    const account = removeFollow(run(start(), 1), OTIS.id)
    expect(openPositions(run(account, 20))).toHaveLength(1)
  })
})

describe('sizing', () => {
  it('uses a fixed amount, your total value or their buy', () => {
    const account = start()
    const size = (follow: Partial<Follow>) =>
      copySize(account, { ...OTIS, ...follow }, 400)
    expect(size({})).toBe(50)
    expect(size({ sizeMode: 'balance', sizePct: 5 })).toBe(50)
    expect(size({ sizeMode: 'match', sizePct: 10 })).toBe(40)
    expect(size({ sizeMode: 'match', sizePct: 50 })).toBe(50)
  })

  it('skips copies that would be tiny', () => {
    const account = run(start({ sizeMode: 'match', sizePct: 0.1 }), 1)
    expect(account.positions).toEqual([])
    expect(texts(account)).toEqual(['your copy would be under $1'])
  })
})

describe('waiting for traders to agree', () => {
  const PIP: Follow = { ...OTIS, id: 'sample-pip', name: 'pip' }
  const rules = { ...DEFAULT_RULES, minTraders: { on: true, amount: 2 } }
  const ready: Account = {
    ...saveFollow(start(), PIP),
    rules,
    coins: {
      biscuit: {
        symbol: 'biscuit',
        priceUsd: 1,
        liquidityUsd: 90_000,
        marketCapUsd: 900_000,
        trail: [],
      },
    },
  }
  const buy = (account: Account, follow: Follow, id: string, at = NOW) =>
    traderBought(
      account,
      follow,
      { id, coinId: 'biscuit', traderBuyUsd: 100, traderPriceUsd: 1 },
      at,
    )

  it('buys on the second trader, and not on the same one twice', () => {
    const one = buy(ready, OTIS, 'a')
    expect(texts(one)).toEqual([
      '1 of the 2 traders you wait for has bought it',
    ])
    expect(buy(one, OTIS, 'b').positions).toEqual([])
    expect(buy(one, PIP, 'c').positions).toHaveLength(1)
  })

  it('forgets traders who sold, and old buys', () => {
    const sold = traderSold(buy(ready, OTIS, 'a'), OTIS, 'biscuit', NOW)
    expect(buy(sold, PIP, 'b').positions).toEqual([])
    const later = '2026-01-02T13:00:01.000Z'
    expect(buy(buy(ready, OTIS, 'a'), PIP, 'b', later).positions).toEqual([])
  })
})

const finished = (id: string, exitPriceUsd: number): Position => ({
  id,
  followId: OTIS.id,
  traderName: 'otis',
  coinId: 'biscuit',
  symbol: 'biscuit',
  openedAt: NOW,
  sizeUsd: 50,
  entryPriceUsd: 1,
  exitPriceUsd,
  closedAt: NOW,
})

describe('losing streak', () => {
  it('counts losses since the last win', () => {
    const positions = [finished('c', 0.5), finished('b', 0.5), finished('a', 2)]
    expect(losingStreak({ ...start(), positions }, NOW)).toBe(2)
  })

  it('stops buying once the streak is reached', () => {
    const rules = { ...DEFAULT_RULES, lossStreak: { on: true, amount: 2 } }
    const positions = [finished('b', 0.9), finished('a', 0.9)]
    const account = run({ ...start(), rules, positions }, 1)
    expect(texts(account)).toEqual(['you had 2 losing trades in a row'])
  })
})

it('never buys a coin on your list', () => {
  const account = run({ ...start(), neverBuy: ['biscuit'] }, 1)
  expect(texts(account)).toEqual(['biscuit is on your never buy list'])
})
