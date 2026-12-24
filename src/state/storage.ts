import { createAccount } from '../engine/account'
import type {
  Account,
  ActivityItem,
  AmountRule,
  AppState,
  BuyFacts,
  Coin,
  Follow,
  Position,
  Reason,
  TradeRules,
  ValuePoint,
} from '../types/koda'

export const STORAGE_KEY = 'koda_state_v4'
export const STATE_VERSION = 4

export function createDefaultState(): AppState {
  return {
    version: STATE_VERSION,
    mode: 'practice',
    rpcUrl: '',
    practice: createAccount(),
    live: createAccount(),
  }
}

export interface LoadResult {
  state: AppState
  /** True when saved data existed but could not be used. */
  damaged: boolean
}

export function loadState(): LoadResult {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    // Storage is blocked. The next save reports this.
    return { state: createDefaultState(), damaged: false }
  }
  if (raw === null) return { state: createDefaultState(), damaged: false }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (isAppState(parsed)) return { state: parsed, damaged: false }
  } catch {
    // Not valid JSON. Use the defaults.
  }
  return { state: createDefaultState(), damaged: true }
}

/** Returns false when the browser refused to save. */
export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

// JSON that parses can still have the wrong shape, so check every field.

type Check<T> = (value: unknown) => value is T
type Shape<T> = { [K in keyof T]-?: (value: unknown) => boolean }

const isText = (value: unknown) => typeof value === 'string'
const isFlag = (value: unknown) => typeof value === 'boolean'
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const isAmount = (value: unknown): value is number =>
  isNumber(value) && value >= 0
const oneOf =
  (...options: string[]) =>
  (value: unknown) =>
    options.some((option) => option === value)
const optional = (check: (value: unknown) => boolean) => (value: unknown) =>
  value === undefined || check(value)
const orNull = (check: (value: unknown) => boolean) => (value: unknown) =>
  value === null || check(value)
const listOf = (check: (value: unknown) => boolean) => (value: unknown) =>
  Array.isArray(value) && value.every(check)
const recordOf = (check: (value: unknown) => boolean) => (value: unknown) =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(check)

function shape<T>(checks: Shape<T>): Check<T> {
  return (value): value is T => {
    if (typeof value !== 'object' || value === null) return false
    const record = value as Record<string, unknown>
    return Object.entries<(value: unknown) => boolean>(checks).every(
      ([key, check]) => check(record[key]),
    )
  }
}

const isSize = (value: unknown) => isAmount(value) && value > 0

const isFollow = shape<Follow>({
  id: isText,
  name: isText,
  active: isFlag,
  sizeMode: oneOf('fixed', 'balance', 'match'),
  sizeUsd: isSize,
  sizePct: isSize,
  exitMode: oneOf('mirror', 'manual'),
  takeProfitPct: isAmount,
  stopLossPct: isAmount,
})

const isAmountRule = shape<AmountRule>({ on: isFlag, amount: isAmount })

const isRules = shape<TradeRules>({
  minLiquidity: isAmountRule,
  minMarketCap: isAmountRule,
  maxMarketCap: isAmountRule,
  minTraderBuy: isAmountRule,
  maxChase: isAmountRule,
  minTraders: isAmountRule,
  maxOpen: isAmountRule,
  dailyLoss: isAmountRule,
  skipRebuys: isFlag,
})

const isFacts = shape<BuyFacts>({
  liquidityUsd: orNull(isAmount),
  marketCapUsd: orNull(isAmount),
  traderBuyUsd: isAmount,
  chasePct: orNull(isNumber),
})

const isActivityItem = shape<ActivityItem>({
  id: isText,
  at: isText,
  outcome: oneOf('copied', 'skipped', 'sold'),
  traderName: isText,
  symbol: isText,
  amountUsd: isAmount,
  reasons: listOf(shape<Reason>({ topic: isText, text: isText })),
  facts: optional(isFacts),
  resultUsd: optional(isNumber),
  coinId: optional(isText),
  signature: optional(isText),
})

const isPosition = shape<Position>({
  id: isText,
  followId: isText,
  traderName: isText,
  coinId: isText,
  symbol: isText,
  openedAt: isText,
  sizeUsd: isSize,
  entryPriceUsd: isAmount,
  exitPriceUsd: optional(isAmount),
  closedAt: optional(isText),
  takeProfitPct: optional(isAmount),
  stopLossPct: optional(isAmount),
})

const isCoin = shape<Coin>({
  symbol: isText,
  priceUsd: isAmount,
  liquidityUsd: orNull(isAmount),
  marketCapUsd: orNull(isAmount),
  trail: listOf(isAmount),
})

const isAccount = shape<Account>({
  autopilot: isFlag,
  cashUsd: isAmount,
  follows: listOf(isFollow),
  rules: isRules,
  positions: listOf(isPosition),
  activity: listOf(isActivityItem),
  history: listOf(shape<ValuePoint>({ at: isText, valueUsd: isAmount })),
  coins: recordOf(isCoin),
  tick: isAmount,
  holdings: listOf(
    shape<Account['holdings'][number]>({ followId: isText, coinId: isText }),
  ),
  sightings: listOf(
    shape<Account['sightings'][number]>({
      followId: isText,
      coinId: isText,
      at: isText,
    }),
  ),
  cursors: recordOf(isText),
})

export const isAppState = shape<AppState>({
  version: (value) => value === STATE_VERSION,
  mode: oneOf('practice', 'live'),
  rpcUrl: isText,
  practice: isAccount,
  live: isAccount,
})
