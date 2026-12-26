import { createAccount } from '../engine/account'
import { createLiveAccount, upgradeMarket } from '../engine/livePlan'
import { DEFAULT_RULES } from '../engine/rules'
import type {
  Account,
  ActivityItem,
  AmountRule,
  AppState,
  BuyFacts,
  Coin,
  Follow,
  HoursRule,
  Order,
  Position,
  Reason,
  RuleSet,
  Targets,
  TradeRules,
  ValuePoint,
  WatchedCoin,
} from '../types/koda'
import { cleanDate, MAX_NUMBER } from '../utils/clean'
import { checkRpcUrl } from '../utils/validation'
import { vault } from './vault'

export const STORAGE_KEY = 'koda_state_v6'
export const STATE_VERSION = 6

/** Where older versions of koda saved the same things. */
const OLD_KEYS = ['koda_state_v5', 'koda_state_v4']
const OLDEST_VERSION = 4

export function createDefaultState(): AppState {
  return {
    version: STATE_VERSION,
    market: 'solana',
    mode: 'practice',
    rpcUrl: '',
    practice: createAccount(),
    live: createLiveAccount(),
  }
}

export interface LoadResult {
  state: AppState
  /** True when saved data existed but could not be used. */
  damaged: boolean
  /** How many single trades, traders or events were unreadable and left out. */
  dropped?: number
  /** The old text, so it can be rescued before a change replaces it. */
  raw?: string
}

export function loadState(): LoadResult {
  let raw: string | null
  try {
    raw = [STORAGE_KEY, ...OLD_KEYS]
      .map((key) => vault.getItem(key))
      .find((saved) => saved !== null) ?? null
  } catch {
    // Storage is blocked. The next save reports this.
    return { state: createDefaultState(), damaged: false }
  }
  if (raw === null) return { state: createDefaultState(), damaged: false }

  try {
    const { state, dropped } = repair(fillIn(JSON.parse(raw)))
    if (isAppState(state)) {
      return {
        state: upgradeMarket(state),
        damaged: false,
        ...(dropped > 0 && { dropped, raw }),
      }
    }
  } catch {
    // Not valid JSON. Use the defaults.
  }
  return { state: createDefaultState(), damaged: true, ...(raw && { raw }) }
}

/** Returns false when the browser refused to save. */
export function saveState(state: AppState): boolean {
  try {
    vault.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

type Loose = Record<string, unknown>
const isLoose = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function fillAccount(account: unknown): unknown {
  if (!isLoose(account)) return account
  const rules = isLoose(account.rules)
    ? { ...DEFAULT_RULES, ...account.rules }
    : account.rules
  return { ...account, rules, neverBuy: account.neverBuy ?? [] }
}

/** Gives data from an older version the settings that did not exist yet. */
export function fillIn(saved: unknown): unknown {
  if (!isLoose(saved)) return saved
  const { version, practice, live, ruleSets } = saved
  if (typeof version !== 'number') return saved
  if (version < OLDEST_VERSION || version > STATE_VERSION) return saved
  return {
    ...saved,
    version: STATE_VERSION,
    practice: fillAccount(practice),
    live: fillAccount(live),
    ...(Array.isArray(ruleSets) && { ruleSets: ruleSets.map(fillAccount) }),
  }
}

// JSON that parses can still have the wrong shape, so check every field.

type Check<T> = (value: unknown) => value is T
type Shape<T> = { [K in keyof T]-?: (value: unknown) => boolean }

const MAX_TEXT = 1_000
/** A copy that costs more than this is no practice for anything. */
const MAX_GAP_PCT = 20
const isText = (value: unknown) =>
  typeof value === 'string' && value.length <= MAX_TEXT
/** Names like "constructor" exist on every object, so they are no key. */
const isKey = (value: unknown) =>
  isText(value) && value !== '' && !((value as string) in Object.prototype)
/** Showing a time that is no time would stop the whole page. */
const isTime = (value: unknown) => cleanDate(value) !== null
const isFlag = (value: unknown) => typeof value === 'boolean'
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Math.abs(value) <= MAX_NUMBER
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
  Object.entries(value).every(([key, item]) => isKey(key) && check(item))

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
  id: isKey,
  name: isText,
  active: isFlag,
  sizeMode: oneOf('fixed', 'balance', 'match'),
  sizeUsd: isSize,
  sizePct: isSize,
  exitMode: oneOf('mirror', 'manual'),
  takeProfitPct: isAmount,
  stopLossPct: isAmount,
  trailPct: optional(isAmount),
  sellHalf: optional(isFlag),
  restProfitPct: optional(isAmount),
  maxMinutes: optional(isAmount),
  breakEvenPct: optional(isAmount),
  maxDayBuys: optional(isAmount),
  maxLossUsd: optional(isAmount),
})

const isAmountRule = shape<AmountRule>({ on: isFlag, amount: isAmount })

const isHour = (value: unknown) =>
  isAmount(value) && Number.isInteger(value) && value <= 23

export const isRules = shape<TradeRules>({
  minLiquidity: isAmountRule,
  minMarketCap: isAmountRule,
  maxMarketCap: isAmountRule,
  minTraderBuy: isAmountRule,
  maxChase: isAmountRule,
  minTraders: isAmountRule,
  maxOpen: isAmountRule,
  dailyLoss: isAmountRule,
  lossStreak: isAmountRule,
  cooldown: isAmountRule,
  maxTrades: isAmountRule,
  maxPerCoin: isAmountRule,
  keepCash: isAmountRule,
  maxDayBuys: isAmountRule,
  dayGain: isAmountRule,
  hours: shape<HoursRule>({ on: isFlag, from: isHour, to: isHour }),
  skipRebuys: isFlag,
  skipUnsafe: isFlag,
})

const isFacts = shape<BuyFacts>({
  priceUsd: optional(isAmount),
  liquidityUsd: orNull(isAmount),
  marketCapUsd: orNull(isAmount),
  traderBuyUsd: isAmount,
  chasePct: orNull(isNumber),
  dangers: optional(orNull(listOf(isText))),
})

const isActivityItem = shape<ActivityItem>({
  id: isText,
  at: isTime,
  outcome: oneOf('copied', 'skipped', 'sold'),
  traderName: isText,
  symbol: isText,
  amountUsd: isAmount,
  reasons: listOf(shape<Reason>({ topic: isText, text: isText })),
  facts: optional(isFacts),
  resultUsd: optional(isNumber),
  coinId: optional(isKey),
  signature: optional(isText),
})

const isPosition = shape<Position>({
  id: isText,
  followId: isKey,
  traderName: isText,
  coinId: isKey,
  symbol: isText,
  openedAt: isTime,
  sizeUsd: isSize,
  entryPriceUsd: isAmount,
  exitPriceUsd: optional(isAmount),
  closedAt: optional(isTime),
  takeProfitPct: optional(isAmount),
  stopLossPct: optional(isAmount),
  trailPct: optional(isAmount),
  sellHalf: optional(isFlag),
  restProfitPct: optional(isAmount),
  maxMinutes: optional(isAmount),
  breakEvenPct: optional(isAmount),
  highPriceUsd: optional(isAmount),
  halfSold: optional(isFlag),
  owedShare: optional(isAmount),
  note: optional(isText),
})

const isWatched = shape<WatchedCoin>({
  id: isKey,
  symbol: isText,
  fromUsd: isSize,
  since: isTime,
  aboveUsd: optional(isSize),
  belowUsd: optional(isSize),
})

const isOrder = shape<Order>({
  id: isText,
  coinId: isKey,
  symbol: isText,
  sizeUsd: isSize,
  priceUsd: isSize,
  placedAt: isTime,
  targets: shape<Targets>({
    takeProfitPct: isAmount,
    stopLossPct: isAmount,
    trailPct: optional(isAmount),
    sellHalf: optional(isFlag),
    restProfitPct: optional(isAmount),
    maxMinutes: optional(isAmount),
    breakEvenPct: optional(isAmount),
  }),
})

const isCoin = shape<Coin>({
  symbol: isText,
  priceUsd: isAmount,
  liquidityUsd: orNull(isAmount),
  marketCapUsd: orNull(isAmount),
  trail: listOf(isAmount),
})

const isPoint = shape<ValuePoint>({ at: isTime, valueUsd: isAmount })

const isHolding = shape<Account['holdings'][number]>({
  followId: isKey,
  coinId: isKey,
})

const isSighting = shape<Account['sightings'][number]>({
  followId: isKey,
  coinId: isKey,
  at: isTime,
})

const isRuleSet = shape<RuleSet>({
  name: isText,
  rules: isRules,
  neverBuy: listOf(isText),
})

const isAccount = shape<Account>({
  autopilot: isFlag,
  cashUsd: isAmount,
  startUsd: optional(isSize),
  gapPct: optional((value) => isAmount(value) && value <= MAX_GAP_PCT),
  follows: listOf(isFollow),
  rules: isRules,
  neverBuy: listOf(isText),
  positions: listOf(isPosition),
  orders: optional(listOf(isOrder)),
  activity: listOf(isActivityItem),
  history: listOf(isPoint),
  coins: recordOf(isCoin),
  tick: isAmount,
  holdings: listOf(isHolding),
  sightings: listOf(isSighting),
  cursors: recordOf(isText),
})

export const isAppState = shape<AppState>({
  version: (value) => value === STATE_VERSION,
  market: optional(oneOf('solana')),
  mode: oneOf('practice', 'live'),
  rpcUrl: (value) => typeof value === 'string' && checkRpcUrl(value) === null,
  watching: optional(listOf(isWatched)),
  ruleSets: optional(listOf(isRuleSet)),
  practice: isAccount,
  live: isAccount,
})

const LISTS: [keyof Account, (value: unknown) => boolean][] = [
  ['follows', isFollow],
  ['positions', isPosition],
  ['orders', isOrder],
  ['activity', isActivityItem],
  ['history', isPoint],
  ['holdings', isHolding],
  ['sightings', isSighting],
]

/**
 * Leaves out single things that cannot be read, so one bad trade never costs
 * you all the others. Everything else still has to be right.
 */
function repair(saved: unknown): { state: unknown; dropped: number } {
  if (!isLoose(saved)) return { state: saved, dropped: 0 }
  let dropped = 0
  const fix = (account: unknown) => {
    if (!isLoose(account)) return account
    const next = { ...account }
    for (const [name, check] of LISTS) {
      const list = next[name]
      if (!Array.isArray(list)) continue
      const good = list.filter(check)
      dropped += list.length - good.length
      next[name] = good
    }
    if (isLoose(next.coins)) {
      // Prices come back by themselves, so these do not count as lost.
      next.coins = Object.fromEntries(
        Object.entries(next.coins).filter(
          ([id, coin]) => isKey(id) && isCoin(coin),
        ),
      )
    }
    return next
  }
  const { rpcUrl, watching, ruleSets } = saved
  const sets = Array.isArray(ruleSets) ? ruleSets.filter(isRuleSet) : undefined
  if (Array.isArray(ruleSets)) dropped += ruleSets.length - sets!.length
  const watched = Array.isArray(watching) ? watching.filter(isWatched) : undefined
  if (Array.isArray(watching)) dropped += watching.length - watched!.length
  const usable = typeof rpcUrl === 'string' && checkRpcUrl(rpcUrl) === null
  const state = {
    ...saved,
    rpcUrl: usable ? rpcUrl : '',
    watching: watched,
    ruleSets: sets,
    practice: fix(saved.practice),
    live: fix(saved.live),
  }
  return { state, dropped }
}
