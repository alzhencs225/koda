/** Both use the real Solana market. practice: pretend money. live: your own. */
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
  /** Sell when the price falls this far from its highest. Missing means off. */
  trailPct?: number
  /** Practice only: sell half at the take profit, and let the rest run. */
  sellHalf?: boolean
  /** Practice only: sell the other half too at this gain. Missing means never. */
  restProfitPct?: number
  /** Sell after this many minutes. Missing or 0 means never. */
  maxMinutes?: number
  /** Once it was up this much, never let it become a loss. */
  breakEvenPct?: number
  /** At most this many of their buys in 24 hours. Missing or 0 means all. */
  maxDayBuys?: number
  /** Stop buying with them once they cost you this much. Missing means never. */
  maxLossUsd?: number
}

export interface AmountRule {
  on: boolean
  /** Dollars, percent or a count, depending on the rule. */
  amount: number
}

/** The hours of the day koda may buy in, on your own clock, from 0 to 23. */
export interface HoursRule {
  on: boolean
  from: number
  to: number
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
  /** Stop buying after this many losing trades in a row. */
  lossStreak: AmountRule
  /** Minutes to wait before buying a coin again. */
  cooldown: AmountRule
  /** The most trades open at the same time. */
  maxTrades: AmountRule
  /** The most dollars in one coin, over all of your trades in it. */
  maxPerCoin: AmountRule
  /** Dollars that copies never touch. */
  keepCash: AmountRule
  /** The most copies in 24 hours, over all traders. */
  maxDayBuys: AmountRule
  /** Stop buying for a while after a good day, in dollars made. */
  dayGain: AmountRule
  hours: HoursRule
  skipRebuys: boolean
  /** Skip coins whose maker can freeze, create or take them. */
  skipUnsafe: boolean
}

export type AmountRuleKey = Exclude<
  keyof TradeRules,
  'skipRebuys' | 'skipUnsafe' | 'hours'
>

/** The facts about a trader's buy that rules look at. Null means unknown. */
export interface BuyFacts {
  /** What the coin cost at that moment. Older ones do not have it. */
  priceUsd?: number
  liquidityUsd: number | null
  marketCapUsd: number | null
  traderBuyUsd: number
  /** How far the price is above what they paid, in percent. */
  chasePct: number | null
  /** What the maker of the coin can still do to you. Missing when not asked. */
  dangers?: string[] | null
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
  /** The trader's own transaction. */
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
  trailPct?: number
  sellHalf?: boolean
  /** Practice only: sell the other half too at this gain. Missing means never. */
  restProfitPct?: number
  maxMinutes?: number
  breakEvenPct?: number
  /** The best price since you bought, for the trailing stop. */
  highPriceUsd?: number
  /** Half was sold at the take profit. The rest never becomes a loss on purpose. */
  halfSold?: boolean
  /** What they sold so far that was too little for you to follow, from 0 to 1. */
  owedShare?: number
  /** Why you did it, or what you learned. In your own words. */
  note?: string
}

/** A set of rules you saved under your own name. */
export interface RuleSet {
  name: string
  rules: TradeRules
  neverBuy: string[]
}

/** A coin you keep an eye on. */
export interface WatchedCoin {
  id: string
  symbol: string
  /** The price when you added it. */
  fromUsd: number
  since: string
  /** Tell me once when the price is here or higher. */
  aboveUsd?: number
  /** Tell me once when the price is here or lower. */
  belowUsd?: number
}

export interface ValuePoint {
  at: string
  valueUsd: number
}

/** When to sell on its own, in percent. 0 means off. */
export interface Targets {
  takeProfitPct: number
  stopLossPct: number
  trailPct?: number
  sellHalf?: boolean
  /** Practice only: sell the other half too at this gain. Missing means never. */
  restProfitPct?: number
  maxMinutes?: number
  breakEvenPct?: number
}

/** Buys a coin once its price fell to a level you chose. */
export interface Order {
  id: string
  coinId: string
  symbol: string
  sizeUsd: number
  /** Buy at this price or lower. */
  priceUsd: number
  placedAt: string
  targets: Targets
}

/** Practice and live each have their own account, so they never mix. */
export interface Account {
  autopilot: boolean
  cashUsd: number
  /** Practice only: the pretend money you started with. Missing means $1,000. */
  startUsd?: number
  /** Practice only: how much worse your price is than theirs, in percent. */
  gapPct?: number
  follows: Follow[]
  rules: TradeRules
  /** Coins to never buy, by name or address, in lowercase. */
  neverBuy: string[]
  positions: Position[]
  /** Practice only. Missing when there never was one. */
  orders?: Order[]
  activity: ActivityItem[]
  /** Total value over time, oldest first. */
  history: ValuePoint[]
  /** Known coins by id, which is the coin's mint address. */
  coins: Record<string, Coin>
  /** Demo on the website only: how many steps its made-up market has taken. */
  tick: number
  /** Demo only: what the sample traders hold. */
  holdings: { followId: string; coinId: string }[]
  /** Recent buys by your traders, used to see when they agree. */
  sightings: { followId: string; coinId: string; at: string }[]
  /** The last transaction read for each wallet. */
  cursors: Record<string, string>
}

export interface AppState {
  version: number
  /** Missing in data from when practice had a made-up market. */
  market?: 'solana'
  mode: Mode
  /** Optional Solana connection to use instead of the public one. */
  rpcUrl: string
  /** Shared by practice and live. Missing when there never was one. */
  watching?: WatchedCoin[]
  /** Your own rule sets, for both modes. Missing when there never was one. */
  ruleSets?: RuleSet[]
  practice: Account
  live: Account
}
