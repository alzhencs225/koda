import { describe, expect, it } from 'vitest'
import { finishedOf, toCsv } from '../app/finished'
import type { Account, Targets } from '../types/koda'
import { formatPrice, formatSpan } from '../utils/format'
import {
  applyTargets,
  buyCoin,
  checkOwnBuy,
  createAccount,
  MAX_FINISHED,
  MAX_HISTORY,
  openPositions,
  recordValue,
  resultOf,
  sellPosition,
  sellShare,
  setTargets,
  totalValue,
  traderBought,
} from './account'

const NOW = '2026-01-02T12:00:00.000Z'
const NO_TARGETS: Targets = { takeProfitPct: 0, stopLossPct: 0 }

function atPrice(account: Account, priceUsd: number): Account {
  const biscuit = {
    symbol: 'biscuit',
    priceUsd,
    liquidityUsd: 90_000,
    marketCapUsd: 900_000,
    trail: [],
  }
  return { ...account, coins: { biscuit } }
}

const ready = atPrice(createAccount(), 1)
const buy = (account: Account, size: number, targets = NO_TARGETS) =>
  buyCoin(account, 'own-1', 'biscuit', size, targets, NOW)

describe('buying a coin yourself', () => {
  it('spends the cash and opens a trade', () => {
    const account = buy(ready, 100)
    expect(account.cashUsd).toBe(900)
    expect(openPositions(account)).toHaveLength(1)
    expect(account.activity[0]).toMatchObject({
      outcome: 'copied',
      traderName: 'you',
      amountUsd: 100,
    })
  })

  it('refuses more than your cash, tiny amounts and unknown coins', () => {
    expect(checkOwnBuy(ready, 1_000)).toBeNull()
    expect(buy(ready, 1_001)).toBe(ready)
    expect(buy(ready, 0.5)).toBe(ready)
    expect(buyCoin(ready, 'x', 'pickle', 50, NO_TARGETS, NOW)).toBe(ready)
  })

  it('sells at its own targets, with nobody to copy', () => {
    const account = buy(ready, 100, { takeProfitPct: 50, stopLossPct: 20 })
    const reasons = (price: number) =>
      applyTargets(atPrice(account, price), NOW).activity[0].reasons[0].text
    expect(reasons(1.1)).toBe('you picked this one')
    expect(reasons(1.6)).toBe('reached your +50% take profit')
    expect(reasons(0.7)).toBe('reached your -20% stop loss')
  })
})

describe('targets on one trade', () => {
  it('win over the targets of the trader', () => {
    const follow = {
      id: 'a',
      name: 'a',
      active: true,
      sizeMode: 'fixed' as const,
      sizeUsd: 50,
      sizePct: 5,
      exitMode: 'mirror' as const,
      takeProfitPct: 10,
      stopLossPct: 0,
    }
    const bought = traderBought(
      { ...ready, follows: [follow] },
      follow,
      { id: 't', coinId: 'biscuit', traderBuyUsd: 100, traderPriceUsd: 1 },
      NOW,
    )
    const open = (account: Account) =>
      openPositions(applyTargets(atPrice(account, 1.5), NOW)).length
    expect(open(bought)).toBe(0)
    expect(open(setTargets(bought, 't', NO_TARGETS))).toBe(1)
  })
})

describe('selling a part', () => {
  /** So big that your own trades do not move the price. */
  const deep = (account: Account): Account => ({
    ...account,
    coins: { biscuit: { ...account.coins.biscuit, liquidityUsd: null } },
  })

  it('keeps the rest open and the total value the same', () => {
    const before = deep(atPrice(buy(ready, 100), 2))
    const after = sellShare(before, 'own-1', 0.25, NOW, 'you sold a part')
    expect(openPositions(after).map((item) => item.sizeUsd)).toEqual([75])
    expect(totalValue(after)).toBeCloseTo(totalValue(before), 6)
  })

  it('adds up to the same result as selling once', () => {
    const before = deep(atPrice(buy(ready, 100), 2))
    let parts = sellShare(before, 'own-1', 0.5, NOW, 'part')
    parts = sellShare(parts, 'own-1', 0.5, NOW, 'part')
    parts = sellPosition(parts, 'own-1', NOW, 'rest')
    const whole = sellPosition(before, 'own-1', NOW, 'all')
    expect(parts.cashUsd).toBeCloseTo(whole.cashUsd, 6)
    expect(new Set(parts.positions.map((item) => item.id)).size).toBe(3)
    expect(new Set(parts.activity.map((item) => item.id)).size).toBe(4)
    const sum = parts.positions.reduce((s, p) => s + (resultOf(p) ?? 0), 0)
    expect(sum).toBeCloseTo(resultOf(whole.positions[0]) ?? 0, 6)
  })

  it('sells everything when the rest would be tiny', () => {
    const sold = sellShare(buy(ready, 2), 'own-1', 0.75, NOW, 'part')
    expect(openPositions(sold)).toEqual([])
    expect(sold.positions).toHaveLength(1)
  })
})

describe('a very long run', () => {
  it('drops the oldest finished trades and keeps every open one', () => {
    let account = buy(ready, 100)
    for (let i = 0; i < MAX_FINISHED + 5; i += 1) {
      const id = `t${i}`
      account = buyCoin(account, id, 'biscuit', 1, NO_TARGETS, NOW)
      account = sellPosition(atPrice(account, 1.02), id, NOW, 'sold')
      account = atPrice(account, 1)
    }
    expect(account.positions).toHaveLength(MAX_FINISHED + 1)
    expect(account.positions[0].id).toBe(`t${MAX_FINISHED + 4}`)
    expect(openPositions(account).map((item) => item.id)).toEqual(['own-1'])
  })
})

describe('value history', () => {
  it('stays small but always reaches back to the start', () => {
    let account = ready
    for (let i = 0; i < 1_000; i += 1) {
      const at = new Date(Date.parse(NOW) + i * 1_000).toISOString()
      account = recordValue(account, at)
      expect(account.history.length).toBeLessThanOrEqual(MAX_HISTORY)
    }
    expect(account.history[0].at).toBe(NOW)
    expect(account.history.at(-1)?.at).toBe('2026-01-02T12:16:39.000Z')
  })
})

describe('prices and times', () => {
  it('shows tiny prices with enough digits', () => {
    expect(formatPrice(0.000019423)).toBe('$0.00001942')
    expect(formatPrice(1234.5)).toBe('$1,234.50')
  })

  it('says how long a trade lasted', () => {
    const after = (ms: number) =>
      formatSpan(NOW, new Date(Date.parse(NOW) + ms).toISOString())
    expect(after(20_000)).toBe('under a minute')
    expect(after(12 * 60_000)).toBe('12 min')
    expect(after(3 * 3_600_000)).toBe('3 h')
    expect(after(49 * 3_600_000)).toBe('2 days')
  })
})

describe('the spreadsheet', () => {
  it('has a line per finished trade and never runs a coin name', () => {
    const sold = sellPosition(buy(ready, 100), 'own-1', NOW, 'sold')
    const tricky = { ...sold.positions[0], symbol: '=1+"1"' }
    const lines = toCsv(finishedOf([tricky])).split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[1].startsWith('"\'=1+""1""","you",')).toBe(true)
  })
})
