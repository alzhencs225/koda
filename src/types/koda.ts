/** practice: a made-up market. live: real traders and real prices. */
export type Mode = 'practice' | 'live'

/** Who sells: the trader you copy, or you. */
export type ExitMode = 'mirror' | 'manual'

/** One trader you copy, plus your settings for copying them. */
export interface Follow {
  /** A sample trader's id, or the wallet address. */
  id: string
  name: string
  active: boolean
  sizeUsd: number
  exitMode: ExitMode
  /** Percent, where 0 means off. */
  takeProfitPct: number
  stopLossPct: number
}

export interface AmountRule {
  on: boolean
  amountUsd: number
}

/** Which buys to copy and which to skip. Rules never block a sell. */
export interface TradeRules {
  minLiquidity: AmountRule
  minMarketCap: AmountRule
  maxMarketCap: AmountRule
  minTraderBuy: AmountRule
  maxOpen: AmountRule
  dailyLoss: AmountRule
  skipRebuys: boolean
}

export type AmountRuleKey = Exclude<keyof TradeRules, 'skipRebuys'>

/** The facts about a trader's buy that rules look at. Null means unknown. */
export interface BuyFacts {
  liquidityUsd: number | null
  marketCapUsd: number | null
  traderBuyUsd: number
}

export interface Coin {
  symbol: string
  priceUsd: number
  liquidityUsd: number | null
  marketCapUsd: number | null
  /** Recent prices, oldest first. */
  trail: number[]
}

/** Why something happened. The topic groups similar reasons in charts. */
export interface Reason {
  topic: string
  text: string
}

export interface ActivityItem {
  id: string
  at: string
  outcome: 'copied' | 'skipped' | 'sold'
  traderName: string
  symbol: string
  /** What you spent on a copy, or got back from a sale. 0 when skipped. */
  amountUsd: number
  reasons: Reason[]
  /** Only for buys. */
  facts?: BuyFacts
  /** Only for sales. */
  resultUsd?: number
  /** The trader's own transaction. Only in live mode. */
  signature?: string
}

export interface Position {
  id: string
  followId: string
  traderName: string
  coinId: string
  symbol: string
  openedAt: string
  sizeUsd: number
  entryPriceUsd: number
  exitPriceUsd?: number
  closedAt?: string
}

export interface ValuePoint {
  at: string
  valueUsd: number
}

/** Practice and live each have their own account, so they never mix. */
export interface Account {
  autopilot: boolean
  cashUsd: number
  follows: Follow[]
  rules: TradeRules
  positions: Position[]
  activity: ActivityItem[]
  /** Total value over time, oldest first. */
  history: ValuePoint[]
  /** Known coins by id. In live mode the id is the coin's mint address. */
  coins: Record<string, Coin>
  /** Practice only: how many steps the made-up market has taken. */
  tick: number
  /** Practice only: what the sample traders hold. */
  holdings: { followId: string; coinId: string }[]
  /** Live only: the last transaction read for each wallet. */
  cursors: Record<string, string>
}

export interface AppState {
  version: number
  mode: Mode
  /** Optional Solana connection to use instead of the public one. */
  rpcUrl: string
  practice: Account
  live: Account
}
