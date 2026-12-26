import { describe, expect, it } from 'vitest'
import type { Account, Follow, TradeRules } from '../types/koda'
import {
  applyTargets,
  copiesToday,
  createAccount,
  openPositions,
  saveFollow,
  sellPosition,
  startOf,
  totalValue,
  traderBought,
} from './account'
import {
  checkRange,
  DEFAULT_RULES,
  describeRules,
  isOpenHour,
  RULE_PRESETS,
  sameRules,
} from './rules'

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

const quote = (priceUsd: number) => ({
  symbol: 'test',
  priceUsd,
  liquidityUsd: 90_000,
  marketCapUsd: 900_000,
  trail: [],
})

/** Every other rule is off, so only the one in the test can say no. */
function start(rules: Partial<TradeRules>, more: Partial<Account> = {}): Account {
  const wideOpen = RULE_PRESETS.find(({ name }) => name === 'wide open')!.rules
  return {
    ...createAccount(),
    coins: { a: quote(1), b: quote(1), c: quote(1) },
    rules: {
      ...wideOpen,
      maxOpen: { on: false, amount: 1 },
      dailyLoss: { on: false, amount: 1 },
      ...rules,
    },
    ...more,
  }
}

function buy(account: Account, coinId: string, now = START, who = follow) {
  return traderBought(
    saveFollow(account, who),
    who,
    {
      id: `${coinId}-${now}-${who.id}`,
      coinId,
      traderBuyUsd: 500,
      traderPriceUsd: 1,
    },
    now,
  )
}

const topic = (account: Account) => account.activity[0].reasons[0]?.topic

describe('limits', () => {
  it('stops at the most open trades', () => {
    const one = buy(start({ maxTrades: { on: true, amount: 1 } }), 'a')
    const two = buy(one, 'b')
    expect(openPositions(two)).toHaveLength(1)
    expect(topic(two)).toBe('too many trades')
    const sold = sellPosition(two, two.positions[0].id, later(1), 'test')
    expect(openPositions(buy(sold, 'b', later(2)))).toHaveLength(1)
  })

  it('counts everything in one coin, but not other coins', () => {
    const one = buy(start({ maxPerCoin: { on: true, amount: 150 } }), 'a')
    expect(topic(buy(one, 'a', later(1)))).toBe('coin limit')
    expect(openPositions(buy(one, 'b', later(1)))).toHaveLength(2)
  })

  it('never touches the cash you keep back', () => {
    const rules = { keepCash: { on: true, amount: 850 } }
    const one = buy(start(rules), 'a')
    const two = buy(one, 'b')
    expect(one.cashUsd).toBe(900)
    expect(two.cashUsd).toBe(900)
    expect(topic(two)).toBe('cash kept back')
  })

  it('stops after enough buys, and starts again a day later', () => {
    const one = buy(start({ maxDayBuys: { on: true, amount: 1 } }), 'a')
    expect(topic(buy(one, 'b', later(60)))).toBe('enough for today')
    expect(openPositions(buy(one, 'b', later(24 * 60 + 1)))).toHaveLength(2)
  })

  it('counts buys per trader', () => {
    const picky = { ...follow, maxDayBuys: 1 }
    const one = buy(start({}), 'a', START, picky)
    const two = buy(one, 'b', later(1), picky)
    expect(topic(two)).toBe('enough from them')
    const other = { ...follow, id: 'other', name: 'other' }
    const three = buy(two, 'b', later(1), other)
    expect(openPositions(three)).toHaveLength(2)
    expect(copiesToday(three, later(2), 'someone')).toBe(1)
  })

  it('stops after a good day', () => {
    let account = buy(start({ dayGain: { on: true, amount: 50 } }), 'a')
    account = { ...account, coins: { ...account.coins, a: quote(2) } }
    account = sellPosition(account, account.positions[0].id, later(1), 'test')
    expect(topic(buy(account, 'b', later(2)))).toBe('good day')
    expect(openPositions(buy(account, 'b', later(24 * 60 + 5)))).toHaveLength(1)
  })
})

describe('hours', () => {
  const at = (hour: number) => new Date(2026, 0, 2, hour, 30).toISOString()

  it('knows the hours of one day', () => {
    const rule = { on: true, from: 8, to: 22 }
    expect(isOpenHour(rule, at(7))).toBe(false)
    expect(isOpenHour(rule, at(8))).toBe(true)
    expect(isOpenHour(rule, at(21))).toBe(true)
    expect(isOpenHour(rule, at(22))).toBe(false)
  })

  it('knows hours that go past midnight', () => {
    const rule = { on: true, from: 22, to: 6 }
    expect(isOpenHour(rule, at(23))).toBe(true)
    expect(isOpenHour(rule, at(3))).toBe(true)
    expect(isOpenHour(rule, at(12))).toBe(false)
  })

  it('skips a buy outside of them', () => {
    const hour = new Date(START).getHours()
    const from = (hour + 1) % 24
    const to = (hour + 2) % 24
    expect(topic(buy(start({ hours: { on: true, from, to } }), 'a'))).toBe(
      'outside your hours',
    )
  })
})

describe('protect a gain', () => {
  const who = { ...follow, breakEvenPct: 20 }
  const move = (account: Account, price: number, minutes: number) =>
    applyTargets(
      { ...account, coins: { ...account.coins, a: quote(price) } },
      later(minutes),
    )

  it('sells before a trade that was up becomes a loss', () => {
    const up = move(buy(start({}), 'a', START, who), 1.5, 1)
    expect(openPositions(up)).toHaveLength(1)
    const back = move(up, 1, 2)
    expect(openPositions(back)).toHaveLength(0)
    expect(back.activity[0].reasons[0].text).toContain('was up 20%')
  })

  it('leaves a trade alone that was never up that much', () => {
    const up = move(buy(start({}), 'a', START, who), 1.1, 1)
    expect(openPositions(move(up, 0.9, 2))).toHaveLength(1)
  })
})

describe('your own practice', () => {
  it('starts with the money you chose', () => {
    const account = createAccount(5_000)
    expect(startOf(account)).toBe(5_000)
    expect(totalValue(account)).toBe(5_000)
    expect(startOf(createAccount())).toBe(1_000)
  })

  it('uses the gap you chose for the price', () => {
    const normal = buy(start({}), 'a')
    const hard = buy(start({}, { gapPct: 5 }), 'a')
    expect(normal.positions[0].entryPriceUsd).toBeCloseTo(1.01)
    expect(hard.positions[0].entryPriceUsd).toBeCloseTo(1.05)
    expect(totalValue(hard)).toBeLessThan(totalValue(normal))
  })
})

describe('sets of rules', () => {
  it('compares and describes them', () => {
    const { rules } = RULE_PRESETS[0]
    expect(sameRules(rules, structuredClone(rules))).toBe(true)
    expect(
      sameRules(rules, { ...rules, hours: { ...rules.hours, from: 9 } }),
    ).toBe(false)
    expect(
      describeRules({ ...rules, hours: { on: true, from: 8, to: 22 } }),
    ).toContain('only buy from 08:00 to 22:00')
  })

  it.each([
    ['half a trade', { maxTrades: { on: true, amount: 1.5 } }],
    ['no buys at all', { maxDayBuys: { on: true, amount: 0 } }],
    ['the same hour twice', { hours: { on: true, from: 8, to: 8 } }],
  ])('refuses %s', (_name, change) => {
    expect(checkRange({ ...DEFAULT_RULES, ...change })).not.toBeNull()
  })

  it('has presets that work', () => {
    for (const { rules } of RULE_PRESETS) expect(checkRange(rules)).toBeNull()
  })
})
