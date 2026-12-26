import type {
  AmountRuleKey,
  BuyFacts,
  HoursRule,
  Reason,
  TradeRules,
} from '../types/koda'
import { formatCompactUsd, formatUsd } from '../utils/format'

export const DEFAULT_RULES: TradeRules = {
  minLiquidity: { on: true, amount: 20_000 },
  minMarketCap: { on: true, amount: 50_000 },
  maxMarketCap: { on: false, amount: 5_000_000 },
  minTraderBuy: { on: true, amount: 25 },
  maxChase: { on: true, amount: 20 },
  minTraders: { on: false, amount: 2 },
  maxOpen: { on: true, amount: 500 },
  dailyLoss: { on: true, amount: 200 },
  lossStreak: { on: false, amount: 3 },
  cooldown: { on: false, amount: 30 },
  maxTrades: { on: false, amount: 10 },
  maxPerCoin: { on: false, amount: 150 },
  keepCash: { on: false, amount: 100 },
  maxDayBuys: { on: false, amount: 20 },
  dayGain: { on: false, amount: 200 },
  hours: { on: false, from: 8, to: 22 },
  skipRebuys: true,
  skipUnsafe: true,
}

export const RULE_PRESETS: {
  name: string
  description: string
  rules: TradeRules
}[] = [
  {
    name: 'strict',
    description: 'bigger coins only, with tight limits.',
    rules: {
      ...DEFAULT_RULES,
      minLiquidity: { on: true, amount: 80_000 },
      minMarketCap: { on: true, amount: 400_000 },
      maxMarketCap: { on: false, amount: 5_000_000 },
      minTraderBuy: { on: true, amount: 100 },
      maxChase: { on: true, amount: 10 },
      minTraders: { on: false, amount: 2 },
      maxOpen: { on: true, amount: 250 },
      dailyLoss: { on: true, amount: 100 },
      lossStreak: { on: true, amount: 3 },
      cooldown: { on: true, amount: 60 },
      maxTrades: { on: true, amount: 6 },
      maxPerCoin: { on: true, amount: 75 },
      maxDayBuys: { on: true, amount: 12 },
      skipRebuys: true,
      skipUnsafe: true,
    },
  },
  {
    name: 'balanced',
    description: 'skips the tiniest coins. what koda starts with.',
    rules: DEFAULT_RULES,
  },
  {
    name: 'wide open',
    description: 'copies almost everything. expect big swings.',
    rules: {
      ...DEFAULT_RULES,
      minLiquidity: { on: false, amount: 20_000 },
      minMarketCap: { on: false, amount: 50_000 },
      maxMarketCap: { on: false, amount: 5_000_000 },
      minTraderBuy: { on: false, amount: 25 },
      maxChase: { on: false, amount: 20 },
      minTraders: { on: false, amount: 2 },
      maxOpen: { on: true, amount: 2_000 },
      dailyLoss: { on: true, amount: 500 },
      lossStreak: { on: false, amount: 3 },
      cooldown: { on: false, amount: 30 },
      skipRebuys: false,
      skipUnsafe: false,
    },
  },
]

export type RuleUnit = '$' | '%' | ''

/** The words around each amount, so rules read as plain sentences. */
export const COIN_RULE_TEXT: {
  key: AmountRuleKey
  before: string
  after: string
  unit?: RuleUnit
}[] = [
  { key: 'minLiquidity', before: 'skip coins with less than', after: 'in liquidity' },
  { key: 'minMarketCap', before: 'skip coins worth less than', after: 'in total' },
  { key: 'maxMarketCap', before: 'skip coins worth more than', after: 'in total' },
  { key: 'minTraderBuy', before: 'skip when they spend under', after: '' },
  {
    key: 'maxChase',
    before: 'skip when the price already ran up more than',
    after: '',
    unit: '%',
  },
]

export const AGREE_RULE_TEXT: (typeof COIN_RULE_TEXT)[number] = {
  key: 'minTraders',
  before: 'wait until',
  after: 'of your traders buy the same coin',
  unit: '',
}

export const LIMIT_RULE_TEXT: typeof COIN_RULE_TEXT = [
  { key: 'maxOpen', before: 'never have more than', after: 'in open trades' },
  {
    key: 'maxTrades',
    before: 'never have more than',
    after: 'trades open at once',
    unit: '',
  },
  { key: 'maxPerCoin', before: 'never put more than', after: 'into one coin' },
  { key: 'keepCash', before: 'always leave', after: 'in cash' },
  {
    key: 'maxDayBuys',
    before: 'stop after',
    after: 'copied buys in 24 hours',
    unit: '',
  },
  { key: 'dailyLoss', before: 'stop buying after losing', after: 'in 24 hours' },
  { key: 'dayGain', before: 'stop buying after making', after: 'in 24 hours' },
  {
    key: 'lossStreak',
    before: 'stop buying after',
    after: 'losing trades in a row',
    unit: '',
  },
  {
    key: 'cooldown',
    before: 'wait',
    after: 'minutes before buying the same coin again',
    unit: '',
  },
]

/** Every reason these rules would skip a buy. Empty means it passes. */
export function checkCoinRules(facts: BuyFacts, rules: TradeRules): Reason[] {
  const { minLiquidity, minMarketCap, maxMarketCap, minTraderBuy, maxChase } =
    rules
  const reasons: (Reason | null)[] = [
    minLiquidity.on
      ? atLeast('liquidity', facts.liquidityUsd, minLiquidity.amount)
      : null,
    minMarketCap.on
      ? atLeast('total value', facts.marketCapUsd, minMarketCap.amount)
      : null,
    maxMarketCap.on
      ? atMost('total value', facts.marketCapUsd, maxMarketCap.amount)
      : null,
    minTraderBuy.on
      ? atLeast('their buy', facts.traderBuyUsd, minTraderBuy.amount)
      : null,
    maxChase.on ? checkChase(facts.chasePct, maxChase.amount) : null,
    rules.skipUnsafe ? checkDangers(facts.dangers) : null,
  ]
  return reasons.filter((reason) => reason !== null)
}

function atLeast(
  name: string,
  value: number | null,
  limit: number,
): Reason | null {
  if (value === null) return unknown(name)
  if (value >= limit) return null
  const [shown, bound] = formatPair(value, limit)
  return {
    topic: `${name} too low`,
    text: `${name} is ${shown}, under your ${bound} minimum`,
  }
}

function atMost(
  name: string,
  value: number | null,
  limit: number,
): Reason | null {
  if (value === null) return unknown(name)
  if (value <= limit) return null
  const [shown, bound] = formatPair(value, limit)
  return {
    topic: `${name} too high`,
    text: `${name} is ${shown}, over your ${bound} maximum`,
  }
}

function checkChase(chasePct: number | null, limit: number): Reason | null {
  if (chasePct === null) return unknown('their price')
  if (chasePct <= limit) return null
  return {
    topic: 'price ran away',
    text: `the price already ran up ${Math.ceil(chasePct)}%, over your ${limit}% limit`,
  }
}

function checkDangers(dangers: BuyFacts['dangers']): Reason | null {
  // Not asked for, as in the demo on the website.
  if (dangers === undefined) return null
  if (dangers === null) return unknown('maker control')
  return dangers.length > 0 ? { topic: 'maker control', text: dangers[0] } : null
}

/** A rule that cannot be checked counts as failed. Skipping costs nothing. */
function unknown(name: string): Reason {
  return { topic: `${name} unknown`, text: `${name} is unknown right now` }
}

function formatPair(value: number, limit: number): [string, string] {
  // Close numbers can round to the same short text, so spell those out.
  const looksEqual = formatCompactUsd(value) === formatCompactUsd(limit)
  const format = looksEqual ? formatUsd : formatCompactUsd
  return [format(value), format(limit)]
}

const isCount = (amount: number) => Number.isInteger(amount) && amount >= 1
const isHour = (hour: number) => Number.isInteger(hour) && hour >= 0 && hour <= 23

/** "08:00", so an hour reads the same everywhere. */
export const showHour = (hour: number) => `${String(hour).padStart(2, '0')}:00`

/** True inside the hours. From 22 to 6 goes past midnight. */
export function isOpenHour({ from, to }: HoursRule, now: string): boolean {
  const hour = new Date(now).getHours()
  return from < to ? hour >= from && hour < to : hour >= from || hour < to
}

/** Names of settings that are part of the rules, in a fixed order. */
const RULE_KEYS = Object.keys(DEFAULT_RULES) as (keyof TradeRules)[]

/** Two sets of rules that would decide the same way. */
export const sameRules = (one: TradeRules, other: TradeRules) =>
  RULE_KEYS.every((key) => {
    const [a, b] = [one[key], other[key]]
    if (typeof a === 'boolean' || typeof b === 'boolean') return a === b
    const names = Object.keys(a) as (keyof typeof a)[]
    return names.every((name) => a[name] === b[name])
  })

/** Every rule that is on, as plain sentences. */
export function describeRules(rules: TradeRules): string[] {
  const amounts = [...COIN_RULE_TEXT, AGREE_RULE_TEXT, ...LIMIT_RULE_TEXT]
  const { hours } = rules
  return [
    ...amounts
      .filter(({ key }) => rules[key].on)
      .map(({ key, before, after, unit = '$' }) => {
        const amount = rules[key].amount.toLocaleString('en-US')
        const shown = unit === '$' ? `$${amount}` : `${amount}${unit}`
        return `${before} ${shown} ${after}`.trim()
      }),
    ...(hours.on
      ? [`only buy from ${showHour(hours.from)} to ${showHour(hours.to)}`]
      : []),
    ...(rules.skipRebuys ? ['skip coins you already hold'] : []),
    ...(rules.skipUnsafe
      ? ['skip coins whose maker can freeze them or create more']
      : []),
  ]
}

/** Returns a message when the rules cannot work. */
export function checkRange(rules: TradeRules): string | null {
  const { minMarketCap, maxMarketCap, minTraders, lossStreak, cooldown } = rules
  const { maxTrades, maxDayBuys, hours } = rules
  if (cooldown.amount < 1) {
    return 'the wait has to be 1 minute or more.'
  }
  if (!Number.isInteger(minTraders.amount) || minTraders.amount < 1) {
    return 'the number of traders has to be a whole number, 1 or more.'
  }
  if (
    !Number.isInteger(lossStreak.amount) ||
    lossStreak.amount < 1
  ) {
    return 'the number of losing trades has to be a whole number, 1 or more.'
  }
  if (!isCount(maxTrades.amount) || !isCount(maxDayBuys.amount)) {
    return 'a number of trades has to be a whole number, 1 or more.'
  }
  if (!isHour(hours.from) || !isHour(hours.to)) {
    return 'an hour goes from 0 to 23.'
  }
  if (hours.on && hours.from === hours.to) {
    return 'the first and the last hour have to be different.'
  }
  if (
    minMarketCap.on &&
    maxMarketCap.on &&
    minMarketCap.amount > maxMarketCap.amount
  ) {
    return 'the lowest total value has to be below the highest one.'
  }
  return null
}
