import type {
  AmountRuleKey,
  BuyFacts,
  Reason,
  TradeRules,
} from '../types/koda'
import { formatCompactUsd, formatUsd } from '../utils/format'

export const DEFAULT_RULES: TradeRules = {
  minLiquidity: { on: true, amountUsd: 20_000 },
  minMarketCap: { on: true, amountUsd: 50_000 },
  maxMarketCap: { on: false, amountUsd: 5_000_000 },
  minTraderBuy: { on: true, amountUsd: 25 },
  maxOpen: { on: true, amountUsd: 500 },
  dailyLoss: { on: true, amountUsd: 200 },
  skipRebuys: true,
}

export const RULE_PRESETS: {
  name: string
  description: string
  rules: TradeRules
}[] = [
  {
    name: 'careful',
    description: 'bigger coins only, with tight limits.',
    rules: {
      minLiquidity: { on: true, amountUsd: 80_000 },
      minMarketCap: { on: true, amountUsd: 400_000 },
      maxMarketCap: { on: false, amountUsd: 5_000_000 },
      minTraderBuy: { on: true, amountUsd: 100 },
      maxOpen: { on: true, amountUsd: 250 },
      dailyLoss: { on: true, amountUsd: 100 },
      skipRebuys: true,
    },
  },
  {
    name: 'balanced',
    description: 'skips the tiniest coins. a good place to start.',
    rules: DEFAULT_RULES,
  },
  {
    name: 'wide open',
    description: 'copies almost everything. expect big swings.',
    rules: {
      minLiquidity: { on: false, amountUsd: 20_000 },
      minMarketCap: { on: false, amountUsd: 50_000 },
      maxMarketCap: { on: false, amountUsd: 5_000_000 },
      minTraderBuy: { on: false, amountUsd: 25 },
      maxOpen: { on: true, amountUsd: 2_000 },
      dailyLoss: { on: true, amountUsd: 500 },
      skipRebuys: false,
    },
  },
]

/** The words around each amount, so rules read as plain sentences. */
export const COIN_RULE_TEXT: {
  key: AmountRuleKey
  before: string
  after: string
}[] = [
  { key: 'minLiquidity', before: 'skip coins with less than', after: 'in liquidity' },
  { key: 'minMarketCap', before: 'skip coins worth less than', after: 'in total' },
  { key: 'maxMarketCap', before: 'skip coins worth more than', after: 'in total' },
  { key: 'minTraderBuy', before: 'skip when they spend under', after: '' },
]

export const LIMIT_RULE_TEXT: typeof COIN_RULE_TEXT = [
  { key: 'maxOpen', before: 'never have more than', after: 'in open trades' },
  { key: 'dailyLoss', before: 'stop buying after losing', after: 'in 24 hours' },
]

/** Every reason these rules would skip a buy. Empty means it passes. */
export function checkCoinRules(facts: BuyFacts, rules: TradeRules): Reason[] {
  const { minLiquidity, minMarketCap, maxMarketCap, minTraderBuy } = rules
  const reasons: (Reason | null)[] = [
    minLiquidity.on
      ? atLeast('liquidity', facts.liquidityUsd, minLiquidity.amountUsd)
      : null,
    minMarketCap.on
      ? atLeast('total value', facts.marketCapUsd, minMarketCap.amountUsd)
      : null,
    maxMarketCap.on
      ? atMost('total value', facts.marketCapUsd, maxMarketCap.amountUsd)
      : null,
    minTraderBuy.on
      ? atLeast('their buy', facts.traderBuyUsd, minTraderBuy.amountUsd)
      : null,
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

/** Returns a message when the market cap range is impossible. */
export function checkRange(rules: TradeRules): string | null {
  const { minMarketCap, maxMarketCap } = rules
  if (
    minMarketCap.on &&
    maxMarketCap.on &&
    minMarketCap.amountUsd > maxMarketCap.amountUsd
  ) {
    return 'the lowest total value has to be below the highest one.'
  }
  return null
}
