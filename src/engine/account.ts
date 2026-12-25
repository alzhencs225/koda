import type {
  Account,
  ActivityItem,
  BuyFacts,
  Coin,
  Follow,
  Position,
  Reason,
  Targets,
  ValuePoint,
} from '../types/koda'
import { formatCompactUsd } from '../utils/format'
import { checkCoinRules, DEFAULT_RULES } from './rules'

// What an account can do. Practice and live mode both use these functions.

export const STARTING_CASH_USD = 1_000
export const MAX_ACTIVITY = 100
export const MAX_HISTORY = 240
export const MAX_TRAIL = 40
/** Older finished trades are dropped, so saving stays fast and possible. */
export const MAX_FINISHED = 2_000

/**
 * A copy always lands after the original, usually at a worse price. Every
 * copied buy costs this much more, and every sale returns this much less.
 */
export const COPY_GAP = 0.01

const DAY_MS = 24 * 60 * 60 * 1000

/** Buys of the same coin count as agreeing when they are this close. */
const AGREE_MS = 60 * 60 * 1000

/** Stands in for a trader on the coins you buy yourself. */
export const YOU = 'you'

/** With less than this in its market, nobody could sell the coin again. */
export const DEAD_LIQUIDITY_USD = 100

/** Copies smaller than this are not worth making. */
export const MIN_COPY_USD = 1

export function createAccount(): Account {
  return {
    autopilot: false,
    cashUsd: STARTING_CASH_USD,
    follows: [],
    rules: DEFAULT_RULES,
    neverBuy: [],
    positions: [],
    activity: [],
    history: [],
    coins: {},
    tick: 0,
    holdings: [],
    sightings: [],
    cursors: {},
  }
}

// ------------------------------------------------------------------ Values

export function valueAt(position: Position, priceUsd: number): number {
  if (position.entryPriceUsd <= 0) return position.sizeUsd
  return position.sizeUsd * (priceUsd / position.entryPriceUsd)
}

function salePrice(account: Account, position: Position): number {
  const price = account.coins[position.coinId]?.priceUsd
  return price === undefined ? position.entryPriceUsd : price * (1 - COPY_GAP)
}

/** What selling right now would return, after the copy gap. */
export function saleValue(account: Account, position: Position): number {
  return valueAt(position, salePrice(account, position))
}

export function openPositions(account: Account): Position[] {
  return account.positions.filter((position) => !position.closedAt)
}

/** Gain or loss of a finished trade, or null while it is open. */
export function resultOf(position: Position): number | null {
  if (position.exitPriceUsd === undefined) return null
  return valueAt(position, position.exitPriceUsd) - position.sizeUsd
}

export function totalValue(account: Account): number {
  return openPositions(account).reduce(
    (sum, position) => sum + saleValue(account, position),
    account.cashUsd,
  )
}

/** Money lost on trades closed in the last 24 hours, or 0 when ahead. */
export function lossToday(account: Account, now: string): number {
  const since = new Date(now).getTime() - DAY_MS
  const result = account.positions.reduce((sum, position) => {
    if (!position.closedAt) return sum
    if (new Date(position.closedAt).getTime() < since) return sum
    return sum + (resultOf(position) ?? 0)
  }, 0)
  return Math.max(0, -result)
}

/** Keeps every other point of a full history, plus the first and the last. */
function thin(history: ValuePoint[]): ValuePoint[] {
  if (history.length <= MAX_HISTORY) return history
  return history.filter(
    (_, index) => index % 2 === 0 || index === history.length - 1,
  )
}

/** Losing trades in a row, newest first, from the last 24 hours. */
export function losingStreak(account: Account, now: string): number {
  const since = new Date(now).getTime() - DAY_MS
  const recent = account.positions
    .filter(({ closedAt }) => closedAt && new Date(closedAt).getTime() >= since)
    .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
  const lastGood = recent.findIndex((item) => (resultOf(item) ?? 0) >= 0)
  return lastGood === -1 ? recent.length : lastGood
}

export function recordValue(account: Account, now: string): Account {
  const point = { at: now, valueUsd: totalValue(account) }
  return {
    ...account,
    history: thin([...account.history, point]),
  }
}

/** Updates a coin and remembers its recent prices. */
export function withPrice(
  previous: Coin | undefined,
  next: Omit<Coin, 'trail'>,
): Coin {
  const trail = [...(previous?.trail ?? []), next.priceUsd].slice(-MAX_TRAIL)
  return { ...next, trail }
}

// ----------------------------------------------------------------- Selling

/** Positions are newest first, so the extra ones at the end go. */
function dropOldest(positions: Position[]): Position[] {
  if (positions.length <= MAX_FINISHED) return positions
  let finished = 0
  return positions.filter((item) => {
    if (!item.closedAt) return true
    finished += 1
    return finished <= MAX_FINISHED
  })
}

/** Sells one position. Does nothing if it is missing or already sold. */
export function sellPosition(
  account: Account,
  positionId: string,
  now: string,
  reason: string,
  signature?: string,
): Account {
  const position = account.positions.find((item) => item.id === positionId)
  if (!position || position.closedAt) return account

  const exitPriceUsd = salePrice(account, position)
  const returned = valueAt(position, exitPriceUsd)

  return addActivity(
    {
      ...account,
      cashUsd: account.cashUsd + returned,
      positions: dropOldest(
        account.positions.map((item) =>
          item.id === positionId
            ? { ...item, exitPriceUsd, closedAt: now }
            : item,
        ),
      ),
    },
    {
      id: `sold-${position.id}`,
      at: now,
      outcome: 'sold',
      traderName: position.traderName,
      symbol: position.symbol,
      amountUsd: returned,
      resultUsd: returned - position.sizeUsd,
      reasons: [{ topic: 'sold', text: reason }],
      signature,
    },
  )
}

/** Sells a share of a position, from 0 to 1. The rest stays open. */
export function sellShare(
  account: Account,
  positionId: string,
  share: number,
  now: string,
  reason: string,
  signature?: string,
): Account {
  const position = account.positions.find((item) => item.id === positionId)
  if (!position || position.closedAt || share <= 0) return account

  const soldUsd = position.sizeUsd * share
  const restUsd = position.sizeUsd - soldUsd
  if (restUsd < MIN_COPY_USD) {
    const tiny = 'you sold it all, because the rest would be tiny'
    const why = share < 1 ? tiny : reason
    return sellPosition(account, positionId, now, why, signature)
  }

  // The sold part becomes its own trade, so its result is counted right.
  const parts = account.positions.filter((item) =>
    item.id.startsWith(`${positionId}~`),
  ).length
  const part = { ...position, id: `${positionId}~${parts + 1}`, sizeUsd: soldUsd }
  const positions = account.positions.flatMap((item) =>
    item.id === positionId ? [{ ...item, sizeUsd: restUsd }, part] : [item],
  )
  return sellPosition({ ...account, positions }, part.id, now, reason, signature)
}

/** A trade's own targets, or the ones you set for its trader. */
export function targetsOf(account: Account, position: Position): Targets {
  const follow = account.follows.find((item) => item.id === position.followId)
  return {
    takeProfitPct: position.takeProfitPct ?? follow?.takeProfitPct ?? 0,
    stopLossPct: position.stopLossPct ?? follow?.stopLossPct ?? 0,
    trailPct: position.trailPct ?? follow?.trailPct ?? 0,
    sellHalf: position.sellHalf ?? follow?.sellHalf ?? false,
    maxMinutes: position.maxMinutes ?? follow?.maxMinutes ?? 0,
  }
}

export function setTargets(
  account: Account,
  positionId: string,
  targets: Targets,
): Account {
  return {
    ...account,
    positions: account.positions.map((item) =>
      item.id === positionId ? { ...item, ...targets } : item,
    ),
  }
}

/** Remembers the best price of every open trade, for the trailing stop. */
function withHighs(account: Account): Account {
  return {
    ...account,
    positions: account.positions.map((item) => {
      const price = account.coins[item.coinId]?.priceUsd
      if (item.closedAt || price === undefined) return item
      const highPriceUsd = Math.max(item.highPriceUsd ?? 0, price)
      return highPriceUsd === item.highPriceUsd ? item : { ...item, highPriceUsd }
    }),
  }
}

interface Reached {
  reason: string
  /** Only at the take profit, when you asked to sell half there. */
  half?: boolean
}

/** The target a trade reached, or null when it should stay open. */
function targetReached(
  account: Account,
  position: Position,
  now: string,
): Reached | null {
  const targets = targetsOf(account, position)
  const { stopLossPct, trailPct = 0, maxMinutes = 0 } = targets
  const change = (saleValue(account, position) / position.sizeUsd - 1) * 100
  // Half was already sold at the target, so the other half may run past it.
  const takeProfitPct = position.halfSold ? 0 : targets.takeProfitPct
  if (takeProfitPct > 0 && change >= takeProfitPct) {
    return {
      reason: `reached your +${takeProfitPct}% take profit`,
      half: targets.sellHalf,
    }
  }
  if (position.halfSold && change <= 0) {
    return { reason: 'back at the price you paid, so the rest was sold too' }
  }
  if (stopLossPct > 0 && change <= -stopLossPct) {
    return { reason: `reached your -${stopLossPct}% stop loss` }
  }
  const price = account.coins[position.coinId]?.priceUsd
  const high = position.highPriceUsd
  if (trailPct > 0 && price !== undefined && high) {
    if (price <= high * (1 - trailPct / 100)) {
      return { reason: `fell ${trailPct}% from its highest price` }
    }
  }
  const minutes =
    (new Date(now).getTime() - new Date(position.openedAt).getTime()) / 60_000
  if (maxMinutes > 0 && minutes >= maxMinutes) {
    return { reason: `open for ${maxMinutes} minutes, your time limit` }
  }
  return null
}

/**
 * Sells anything that reached one of its targets. Real trades are always sold
 * as a whole, so there "sell half" counts as "sell".
 */
export function applyTargets(
  before: Account,
  now: string,
  wholeOnly = false,
): Account {
  const account = withHighs(before)
  return openPositions(account).reduce((current, position) => {
    const reached = targetReached(current, position, now)
    if (!reached) return current
    const { reason, half } = reached
    if (!half || wholeOnly) {
      return sellPosition(current, position.id, now, reason)
    }
    const sold = sellShare(
      current,
      position.id,
      0.5,
      now,
      `${reason}, so half was sold`,
    )
    return {
      ...sold,
      positions: sold.positions.map((item) =>
        item.id === position.id ? { ...item, halfSold: true } : item,
      ),
    }
  }, account)
}

/** A sale this close to everything counts as everything. */
const NEARLY_ALL = 0.95

/**
 * The trader sold a share of what they had, from 0 to 1. Sells the same share
 * of your copy, unless you chose to decide. Tiny sales add up first, so your
 * list does not fill with trades of a few cents.
 */
export function traderSold(
  account: Account,
  follow: Follow,
  coinId: string,
  now: string,
  signature?: string,
  share = 1,
): Account {
  // Someone who sold no longer agrees that the coin is a buy.
  const sightings = account.sightings.filter(
    (item) => item.followId !== follow.id || item.coinId !== coinId,
  )
  const next = { ...account, sightings }
  if (follow.exitMode === 'manual') return next
  return openPositions(next)
    .filter((item) => item.followId === follow.id && item.coinId === coinId)
    .reduce((current, item) => {
      const total = 1 - (1 - (item.owedShare ?? 0)) * (1 - share)
      if (total >= NEARLY_ALL) {
        const reason = `${follow.name} sold`
        return sellPosition(current, item.id, now, reason, signature)
      }
      const tooLittle = item.sizeUsd * total < MIN_COPY_USD
      const owed: Account = {
        ...current,
        positions: current.positions.map((other) =>
          other.id === item.id
            ? { ...other, owedShare: tooLittle ? total : undefined }
            : other,
        ),
      }
      if (tooLittle) return owed
      const percent = total < 0.01 ? 'under 1' : Math.round(total * 100)
      const reason = `${follow.name} sold ${percent}% of theirs`
      return sellShare(owed, item.id, total, now, reason, signature)
    }, next)
}

// ------------------------------------------------------------------ Buying

/** What copying this buy would cost you, before any rules. */
export function copySize(
  account: Account,
  follow: Follow,
  traderBuyUsd: number,
): number {
  const { sizeMode, sizeUsd, sizePct } = follow
  const size = {
    fixed: sizeUsd,
    balance: totalValue(account) * (sizePct / 100),
    match: Math.min(sizeUsd, traderBuyUsd * (sizePct / 100)),
  }[sizeMode]
  return Math.round(size * 100) / 100
}

/** Remembers this buy, and forgets ones too old to count. */
function withSighting(
  account: Account,
  followId: string,
  coinId: string,
  at: string,
): Account {
  const since = new Date(at).getTime() - AGREE_MS
  const recent = account.sightings.filter(
    (item) =>
      new Date(item.at).getTime() >= since &&
      (item.followId !== followId || item.coinId !== coinId),
  )
  return { ...account, sightings: [...recent, { followId, coinId, at }] }
}

/** Every reason to skip this buy: coin rules first, then account limits. */
function reasonsToSkip(
  account: Account,
  coinId: string,
  facts: BuyFacts,
  size: number,
  now: string,
): Reason[] {
  const { rules, coins, sightings } = account
  const open = openPositions(account)
  const reasons = checkCoinRules(facts, rules)

  if (rules.minTraders.on) {
    const needed = rules.minTraders.amount
    const agreed = sightings.filter((item) => item.coinId === coinId).length
    if (agreed < needed) {
      reasons.push({
        topic: 'waiting for others',
        text: `${agreed} of the ${needed} traders you wait for ${agreed === 1 ? 'has' : 'have'} bought it`,
      })
    }
  }

  const { symbol } = coins[coinId]
  const names = [symbol.toLowerCase(), coinId.toLowerCase()]
  if (names.some((name) => account.neverBuy.includes(name))) {
    reasons.push({
      topic: 'on your never list',
      text: `${symbol} is on your never buy list`,
    })
  }
  if (rules.skipRebuys && open.some((item) => item.coinId === coinId)) {
    reasons.push({
      topic: 'already held',
      text: `you already hold ${coins[coinId].symbol}`,
    })
  }
  if (rules.cooldown.on) {
    const since = new Date(now).getTime() - rules.cooldown.amount * 60_000
    const recent = account.positions.some(
      (item) =>
        item.coinId === coinId &&
        new Date(item.closedAt ?? item.openedAt).getTime() > since,
    )
    if (recent) {
      reasons.push({
        topic: 'too soon again',
        text: `you traded ${symbol} in the last ${rules.cooldown.amount} minutes`,
      })
    }
  }
  if (rules.maxOpen.on) {
    const spent = open.reduce((sum, item) => sum + item.sizeUsd, 0)
    if (spent + size > rules.maxOpen.amount) {
      const limit = formatCompactUsd(rules.maxOpen.amount)
      reasons.push({
        topic: 'open trade limit',
        text: `it would pass your ${limit} limit for open trades`,
      })
    }
  }
  if (
    rules.dailyLoss.on &&
    lossToday(account, now) >= rules.dailyLoss.amount
  ) {
    const limit = formatCompactUsd(rules.dailyLoss.amount)
    reasons.push({
      topic: 'daily loss limit',
      text: `you reached your ${limit} daily loss limit`,
    })
  }
  if (
    rules.lossStreak.on &&
    losingStreak(account, now) >= rules.lossStreak.amount
  ) {
    reasons.push({
      topic: 'losing streak',
      text: `you had ${rules.lossStreak.amount} losing trades in a row`,
    })
  }
  if (size < MIN_COPY_USD) {
    reasons.push({
      topic: 'copy too small',
      text: `your copy would be under ${formatCompactUsd(MIN_COPY_USD)}`,
    })
  }
  if (account.cashUsd < size) {
    reasons.push({ topic: 'not enough cash', text: 'not enough cash left' })
  }
  return reasons
}

export interface TraderBuy {
  /** Unique for this buy, so the same one is never copied twice. */
  id: string
  coinId: string
  traderBuyUsd: number
  /** What they paid per coin, when known. */
  traderPriceUsd: number | null
  /** What the maker of the coin can still do. Null when it is unknown. */
  dangers?: string[] | null
  signature?: string
}

/** The trader bought a coin that is already in account.coins. */
export function traderBought(
  before: Account,
  follow: Follow,
  buy: TraderBuy,
  now: string,
): Account {
  const coin = before.coins[buy.coinId]
  const activityId = `buy-${buy.id}`
  if (!coin || before.activity.some((item) => item.id === activityId)) {
    return before
  }
  const account = withSighting(before, follow.id, buy.coinId, now)
  const size = copySize(account, follow, buy.traderBuyUsd)

  const facts: BuyFacts = {
    liquidityUsd: coin.liquidityUsd,
    marketCapUsd: coin.marketCapUsd,
    traderBuyUsd: buy.traderBuyUsd,
    chasePct: buy.traderPriceUsd
      ? (coin.priceUsd / buy.traderPriceUsd - 1) * 100
      : null,
    ...(buy.dangers !== undefined && { dangers: buy.dangers }),
  }
  const skipped = reasonsToSkip(
    account,
    buy.coinId,
    facts,
    size,
    now,
  )
  const copied = skipped.length === 0
  const next = addActivity(account, {
    id: activityId,
    at: now,
    outcome: copied ? 'copied' : 'skipped',
    traderName: follow.name,
    symbol: coin.symbol,
    amountUsd: copied ? size : 0,
    reasons: copied
      ? [{ topic: 'copied', text: 'passed all of your rules' }]
      : skipped,
    facts,
    coinId: copied ? undefined : buy.coinId,
    signature: buy.signature,
  })
  if (!copied) return next

  const position: Position = {
    id: buy.id,
    followId: follow.id,
    traderName: follow.name,
    coinId: buy.coinId,
    symbol: coin.symbol,
    openedAt: now,
    sizeUsd: size,
    entryPriceUsd: coin.priceUsd * (1 + COPY_GAP),
  }
  return {
    ...next,
    cashUsd: next.cashUsd - size,
    positions: [position, ...next.positions],
  }
}

/** Why you cannot buy for this amount, or null when you can. */
export function checkOwnBuy(account: Account, sizeUsd: number): string | null {
  if (sizeUsd < MIN_COPY_USD) {
    return `spend at least ${formatCompactUsd(MIN_COPY_USD)}.`
  }
  if (sizeUsd > account.cashUsd) return 'that is more than your cash.'
  return null
}

/** Buys a coin you picked yourself. Your rules only decide about copies. */
export function buyCoin(
  account: Account,
  id: string,
  coinId: string,
  sizeUsd: number,
  targets: Targets,
  now: string,
  why = 'you picked this one',
): Account {
  const coin = account.coins[coinId]
  if (!coin || checkOwnBuy(account, sizeUsd)) return account

  const position: Position = {
    id,
    followId: YOU,
    traderName: YOU,
    coinId,
    symbol: coin.symbol,
    openedAt: now,
    sizeUsd,
    entryPriceUsd: coin.priceUsd * (1 + COPY_GAP),
    ...targets,
  }
  return addActivity(
    {
      ...account,
      cashUsd: account.cashUsd - sizeUsd,
      positions: [position, ...account.positions],
    },
    {
      id: `buy-${id}`,
      at: now,
      outcome: 'copied',
      traderName: YOU,
      symbol: coin.symbol,
      amountUsd: sizeUsd,
      reasons: [{ topic: 'own pick', text: why }],
    },
  )
}

// ----------------------------------------------------------------- Follows

/** Everyone to listen to: who you copy, and who you still hold a coin from. */
export function walletsOf(account: Account): string[] {
  const open = openPositions(account)
  return account.follows
    .filter(
      ({ id, active }) => active || open.some((item) => item.followId === id),
    )
    .map((follow) => follow.id)
}

/** The settings a new trader starts with. */
export function firstFollow(id: string, name: string, sizeUsd: number): Follow {
  return {
    id,
    name,
    active: true,
    sizeMode: 'fixed',
    sizeUsd,
    sizePct: 5,
    exitMode: 'mirror',
    takeProfitPct: 0,
    stopLossPct: 50,
  }
}

export function saveFollow(account: Account, follow: Follow): Account {
  const exists = account.follows.some((item) => item.id === follow.id)
  return {
    ...account,
    follows: exists
      ? account.follows.map((item) => (item.id === follow.id ? follow : item))
      : [...account.follows, follow],
  }
}

/** Stops copying someone. Open positions stay, and are yours to sell. */
export function removeFollow(account: Account, followId: string): Account {
  const { [followId]: _removed, ...cursors } = account.cursors
  return {
    ...account,
    follows: account.follows.filter((item) => item.id !== followId),
    holdings: account.holdings.filter((item) => item.followId !== followId),
    sightings: account.sightings.filter((item) => item.followId !== followId),
    cursors,
  }
}

function addActivity(account: Account, item: ActivityItem): Account {
  return {
    ...account,
    activity: [item, ...account.activity].slice(0, MAX_ACTIVITY),
  }
}

export const MAX_NOTE = 280

/** Your own words about a trade. An empty note takes it away. */
export function setNote(account: Account, id: string, text: string): Account {
  const note = text.trim().slice(0, MAX_NOTE) || undefined
  return {
    ...account,
    positions: account.positions.map((item) =>
      item.id === id ? { ...item, note } : item,
    ),
  }
}
