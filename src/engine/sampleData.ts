/** Everything in this file is made up. No real trader or coin is shown. */

export interface SampleCoin {
  symbol: string
  priceUsd: number
  liquidityUsd: number
  marketCapUsd: number
}

export const SAMPLE_COINS: readonly SampleCoin[] = [
  coin('biscuit', 0.0042, 85_000, 420_000),
  coin('pickle', 0.00031, 8_000, 96_000),
  coin('waffle', 0.24, 310_000, 2_400_000),
  coin('turnip', 0.000087, 32_000, 21_000),
  coin('noodle', 0.0019, 46_000, 190_000),
  coin('pebble', 0.000019, 4_500, 19_000),
  coin('mochi', 0.011, 120_000, 1_100_000),
  coin('wobble', 0.00074, 27_000, 74_000),
  coin('comet', 0.052, 540_000, 5_200_000),
  coin('fizz', 0.00012, 14_000, 120_000),
  coin('sprout', 0.0063, 64_000, 630_000),
  coin('tofu', 0.00205, 21_000, 205_000),
  coin('dumpling', 0.0088, 72_000, 510_000),
  coin('acorn', 0.00054, 39_000, 260_000),
  coin('pretzel', 0.031, 210_000, 1_700_000),
  coin('bubble', 0.000046, 6_000, 34_000),
  coin('lantern', 0.0125, 95_000, 880_000),
]

function coin(
  symbol: string,
  priceUsd: number,
  liquidityUsd: number,
  marketCapUsd: number,
): SampleCoin {
  return { symbol, priceUsd, liquidityUsd, marketCapUsd }
}

/** The first buys are fixed for any trader, so a first visit shows a copy and a skip. */
export const OPENING_BUYS: readonly string[] = ['biscuit', 'pickle', 'waffle']

/** How a sample trader behaves. The descriptions match these numbers. */
export interface SampleTrader {
  id: string
  name: string
  style: string
  description: string
  /** Chance of selling instead of buying, once they hold something. */
  sellChance: number
  minBuyUsd: number
  maxBuyUsd: number
  /** Only buys coins with a market cap in this range. */
  minMarketCapUsd: number
  maxMarketCapUsd: number
}

export const SAMPLE_TRADERS: readonly SampleTrader[] = [
  {
    id: 'sample-otis',
    name: 'otis',
    style: 'steady owl',
    description: 'sticks to bigger coins and takes time to sell.',
    sellChance: 0.35,
    minBuyUsd: 200,
    maxBuyUsd: 900,
    minMarketCapUsd: 150_000,
    maxMarketCapUsd: Infinity,
  },
  {
    id: 'sample-fern',
    name: 'fern',
    style: 'cheerful frog',
    description: 'jumps on mid-sized coins and hops off early.',
    sellChance: 0.55,
    minBuyUsd: 100,
    maxBuyUsd: 700,
    minMarketCapUsd: 100_000,
    maxMarketCapUsd: 1_500_000,
  },
  {
    id: 'sample-pip',
    name: 'pip',
    style: 'quick fox',
    description: 'hops between small coins and sells fast.',
    sellChance: 0.65,
    minBuyUsd: 60,
    maxBuyUsd: 400,
    minMarketCapUsd: 0,
    maxMarketCapUsd: 450_000,
  },
  {
    id: 'sample-mabel',
    name: 'mabel',
    style: 'patient turtle',
    description: 'makes big buys in big coins and holds the longest.',
    sellChance: 0.2,
    minBuyUsd: 1_000,
    maxBuyUsd: 4_000,
    minMarketCapUsd: 400_000,
    maxMarketCapUsd: Infinity,
  },
  {
    id: 'sample-juno',
    name: 'juno',
    style: 'curious penguin',
    description: 'tries a bit of everything, with lots of tiny buys.',
    sellChance: 0.45,
    minBuyUsd: 5,
    maxBuyUsd: 150,
    minMarketCapUsd: 0,
    maxMarketCapUsd: Infinity,
  },
]
