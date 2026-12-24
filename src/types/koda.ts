/** practice: a made-up market. live: real traders and real prices. */
export type Mode = 'practice' | 'live'

/** Who sells: the trader you copy, or you. */
export type ExitMode = 'mirror' | 'manual'

/** A fixed amount, a share of your total value, or a share of their buy. */
export type SizeMode = 'fixed' | 'balance' | 'match'

/** One trader you copy, plus your settings for copying them. */
export interface Follow {
  /** A sample trader's id, or the wallet address. */
  id: string
  name: string
  active: boolean
  sizeMode: SizeMode
  /** The amount per trade. In match mode, the most a trade can cost. */
  sizeUsd: number
  /** Percent, used by the balance and match modes. */
  sizePct: number
  exitMode: ExitMode
  /** Percent, where 0 means off. */
  takeProfitPct: number
  stopLossPct: number
}

export interface AmountRule {
  on: boolean
  /** Dollars, percent or a count, depending on the rule. */
  amount: number
}

/** Which buys to copy and which to skip. Rules never block a sell. */
export interface TradeRules {
  minLiquidity: AmountRule
  minMarketCap: AmountRule
  maxMarketCap: AmountRule
  minTraderBuy: AmountRule
  /** How far the price may have run past what they paid, in percent. */
  maxChase: AmountRule
  /** How many of your traders have to buy a coin before you do. */
  minTraders: AmountRule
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
  /** How far the price is above what they paid, in percent. */
  chasePct: number | null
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
  /** Only for skipped buys, so you can still buy the coin yourself. */
  coinId?: string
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
  /** Targets for this trade only. They win over the trader's targets. */
  takeProfitPct?: number
  stopLossPct?: number
}

export interface ValuePoint {
  at: string
  valueUsd: number
}

/** When to sell on its own, in percent. 0 means off. */
export interface Targets {
  takeProfitPct: number
  stopLossPct: number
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
  /** Recent buys by your traders, used to see when they agree. */
  sightings: { followId: string; coinId: string; at: string }[]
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
