import { describe, expect, it } from 'vitest'
import type { Account, Follow } from '../types/koda'
import {
  applyTargets,
  createAccount,
  openPositions,
  saveFollow,
  setTargets,
  traderBought,
  traderSold,
} from './account'

const START = '2026-01-02T12:00:00.000Z'
const later = (minutes: number) =>
  new Date(Date.parse(START) + minutes * 60_000).toISOString()

const follow: Follow = {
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

function at(account: Account, priceUsd: number): Account {
  const coin = {
    symbol: 'test',
    priceUsd,
    liquidityUsd: 90_000,
    marketCapUsd: 900_000,
    trail: [],
  }
  return { ...account, coins: { coin } }
}

function buy(
  account: Account,
  settings: Partial<Follow>,
  extra: { id?: string; now?: string; dangers?: string[] | null } = {},
) {
  const { id = 'one', now = START, dangers } = extra
  const who = { ...follow, ...settings }
  return traderBought(
    saveFollow(at(account, 1), who),
    who,
    { id, coinId: 'coin', traderBuyUsd: 500, traderPriceUsd: 1, dangers },
    now,
  )
}

const lastReason = (account: Account) => account.activity[0].reasons[0]

describe('trailing stop', () => {
  it('follows the price up and sells after the fall', () => {
    let account = buy(createAccount(), { trailPct: 20 })
    account = applyTargets(at(account, 3), later(1))
    account = applyTargets(at(account, 2.5), later(2))
    expect(openPositions(account)).toHaveLength(1)
    account = applyTargets(at(account, 2.4), later(3))
    expect(openPositions(account)).toEqual([])
    expect(lastReason(account).text).toBe('fell 20% from its highest price')
  })
})

describe('selling half at the take profit', () => {
  const settings = { takeProfitPct: 50, stopLossPct: 50, sellHalf: true }

  it('sells half, lets the rest run, and protects it', () => {
    let account = buy(createAccount(), settings)
    account = applyTargets(at(account, 2), later(1))
    expect(openPositions(account)[0].sizeUsd).toBe(50)
    account = applyTargets(at(account, 5), later(2))
    expect(openPositions(account)).toHaveLength(1)
    account = applyTargets(at(account, 1), later(3))
    expect(openPositions(account)).toEqual([])
    expect(lastReason(account).text).toContain('back at the price you paid')
    expect(account.cashUsd).toBeGreaterThan(1_000)
  })

  it('sells the other half at a second target', () => {
    let account = buy(createAccount(), { ...settings, restProfitPct: 200 })
    // One jump past both still takes two steps, so each half has its reason.
    account = applyTargets(at(account, 4), later(1))
    expect(openPositions(account)[0].sizeUsd).toBe(50)
    account = applyTargets(at(account, 2.9), later(2))
    expect(openPositions(account)).toHaveLength(1)
    account = applyTargets(at(account, 3.2), later(3))
    expect(openPositions(account)).toEqual([])
    expect(lastReason(account).text).toBe('the other half reached your +200%')
  })

  it('listens to a new take profit after the first half was sold', () => {
    let account = buy(createAccount(), settings)
    account = applyTargets(at(account, 2), later(1))
    const [left] = openPositions(account)
    account = setTargets(account, left.id, { ...settings, sellHalf: false, takeProfitPct: 300 })
    account = applyTargets(at(account, 3), later(2))
    expect(openPositions(account)).toHaveLength(1)
    account = applyTargets(at(account, 5), later(3))
    expect(openPositions(account)).toEqual([])
  })

  it('sells everything when only whole sales are possible', () => {
    const account = buy(createAccount(), settings)
    const sold = applyTargets(at(account, 2), later(1), true)
    expect(openPositions(sold)).toEqual([])
  })
})

it('sells when the time is up', () => {
  const account = buy(createAccount(), { maxMinutes: 30 })
  expect(openPositions(applyTargets(account, later(29)))).toHaveLength(1)
  expect(openPositions(applyTargets(account, later(30)))).toEqual([])
})

describe('when they sell', () => {
  it('sells the same share, and all of it at the end', () => {
    const bought = buy(createAccount(), {})
    const some = traderSold(bought, follow, 'coin', later(1), 'tx1', 0.4)
    expect(openPositions(some)[0].sizeUsd).toBeCloseTo(60)
    expect(lastReason(some).text).toBe('someone sold 40% of theirs')
    const none = traderSold(some, follow, 'coin', later(2), 'tx2', 0.97)
    expect(openPositions(none)).toEqual([])
  })

  it('adds up tiny sales until they are worth following', () => {
    const bought = buy(createAccount(), {})
    const sliver = (account: typeof bought, minute: number) =>
      traderSold(account, follow, 'coin', later(minute), 'tx', 0.004)
    const twice = sliver(sliver(bought, 1), 2)
    expect(twice.positions).toHaveLength(1)
    expect(twice.activity).toHaveLength(bought.activity.length)
    expect(openPositions(twice)[0].sizeUsd).toBe(100)

    const third = sliver(twice, 3)
    expect(openPositions(third)[0].sizeUsd).toBeCloseTo(100 * 0.996 ** 3)
    expect(openPositions(third)[0].owedShare).toBeUndefined()
    expect(lastReason(third).text).toBe('someone sold 1% of theirs')
  })
})

describe('new rules', () => {
  it('waits before buying the same coin again', () => {
    const { rules } = createAccount()
    const cooldown = { on: true, amount: 30 }
    const first = buy(
      { ...createAccount(), rules: { ...rules, cooldown } },
      {},
    )
    const sold = traderSold(first, follow, 'coin', later(5))
    const early = buy(sold, {}, { id: 'two', now: later(20) })
    expect(lastReason(early).topic).toBe('too soon again')
    const fine = buy(sold, {}, { id: 'three', now: later(40) })
    expect(openPositions(fine)).toHaveLength(1)
  })

  it('skips coins their maker controls, and ones that could not be checked', () => {
    const trap = 'the maker can stop you from selling'
    const unsafe = buy(createAccount(), {}, { dangers: [trap] })
    expect(lastReason(unsafe).text).toBe(trap)
    const unknown = buy(createAccount(), {}, { dangers: null })
    expect(lastReason(unknown).topic).toBe('maker control unknown')
    const safe = buy(createAccount(), {}, { dangers: [] })
    expect(openPositions(safe)).toHaveLength(1)
  })
})
