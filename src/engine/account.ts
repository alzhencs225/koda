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
import { formatCompactUsd, shortAddress } from '../utils/format'
import { checkCoinRules, DEFAULT_RULES, isOpenHour, showHour } from './rules'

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

export function createAccount(startUsd = STARTING_CASH_USD): Account {
  return {
    autopilot: false,
    cashUsd: startUsd,
    ...(startUsd !== STARTING_CASH_USD && { startUsd }),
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

/** The pretend money this account began with. */
export const startOf = (account: Account) => account.startUsd ?? STARTING_CASH_USD

/** How much worse your price is than the market's, as a share. */
export const gapOf = (account: Account) =>
  account.gapPct === undefined ? COPY_GAP : account.gapPct / 100

// ------------------------------------------------------------------ Values

export function valueAt(position: Position, priceUsd: number): number {
  if (position.entryPriceUsd <= 0) return position.sizeUsd
  return position.sizeUsd * (priceUsd / position.entryPriceUsd)
}

/** Half of a market is coins and half is money. A trade meets one half. */
const oneSide = (coin: Coin) =>
  coin.liquidityUsd === null ? Infinity : coin.liquidityUsd / 2

/** Nobody can really buy or sell in a market this empty. */
export const isDead = (coin: Pick<Coin, 'liquidityUsd'>) =>
  coin.liquidityUsd !== null && coin.liquidityUsd < DEAD_LIQUIDITY_USD

/**
 * What a buy of this size pays per coin. It lands late, and it pushes the price
 * up itself: a little in a big market, a lot in a small one.
 */
export function buyPrice(account: Account, coin: Coin, sizeUsd: number): number {
  return coin.priceUsd * (1 + gapOf(account)) * (1 + sizeUsd / oneSide(coin))
}

function salePrice(account: Account, position: Position): number {
  const coin = account.coins[position.coinId]
  if (!coin) return position.entryPriceUsd
  const price = coin.priceUsd * (1 - gapOf(account))
  const worth = valueAt(position, price)
  // Your own sale pushes the price down, and an empty market pays nothing.
  return worth === 0 ? 0 : price / (1 + worth / oneSide(coin))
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

/** What trades closed in the last 24 hours made or lost together. */
export function resultToday(account: Account, now: string): number {
  const since = new Date(now).getTime() - DAY_MS
  return account.positions.reduce((sum, position) => {
    if (!position.closedAt) return sum
    if (new Date(position.closedAt).getTime() < since) return sum
    return sum + (resultOf(position) ?? 0)
  }, 0)
}

/** Money lost on trades closed in the last 24 hours, or 0 when ahead. */
export const lossToday = (account: Account, now: string) =>
  Math.max(0, -resultToday(account, now))

/** Copied buys in the last 24 hours, from everyone or from one trader. */
export function copiesToday(
  account: Account,
  now: string,
  followId?: string,
): number {
  const since = new Date(now).getTime() - DAY_MS
  return account.positions.filter(
    (item) =>
      item.followId !== YOU &&
      (followId === undefined || item.followId === followId) &&
      // A part that was sold is not a buy of its own.
      !item.id.includes(PART) &&
      new Date(item.openedAt).getTime() >= since,
  ).length
}

/** Keeps every other point of a full history, plus the first and the last. */
function thin(history: ValuePoint[]): ValuePoint[] {
  if (history.length <= MAX_HISTORY) return history
  return history.filter(
    (_, index) => index % 2 === 0 || index === history.length - 1,
  )
}

/** A part that was sold is named after its trade, with this in between. */
const PART = '~'
export const tradeOf = (position: Position) => position.id.split(PART)[0]

export interface FinishedTrade {
  symbol: string
  traderName: string
  resultUsd: number
  openedAt: string
  /** When the last part was sold. */
  closedAt: string
}

/** Finished trades, newest first, with the parts of one trade added up. */
export function finishedTrades(positions: Position[]): FinishedTrade[] {
  const trades = new Map<string, FinishedTrade>()
  for (const item of positions) {
    const { closedAt, openedAt } = item
    if (!closedAt) continue
    const known = trades.get(tradeOf(item))
    trades.set(tradeOf(item), {
      symbol: item.symbol,
      traderName: item.traderName,
      openedAt,
      closedAt: known && known.closedAt > closedAt ? known.closedAt : closedAt,
      resultUsd: (known?.resultUsd ?? 0) + (resultOf(item) ?? 0),
    })
  }
  return [...trades.values()].sort((a, b) => b.closedAt.localeCompare(a.closedAt))
}

/**
 * Losing trades in a row, newest first, from the last 24 hours. A trade that
 * was sold in three parts is still one trade.
 */
export function losingStreak(account: Account, now: string): number {
  const since = new Date(now).getTime() - DAY_MS
  const recent = finishedTrades(account.positions).filter(
    ({ closedAt }) => new Date(closedAt).getTime() >= since,
  )
  const lastGood = recent.findIndex(({ resultUsd }) => resultUsd >= 0)
  return lastGood === -1 ? recent.length : lastGood
}

/** What one trader made or lost for you, open trades included. */
export function resultWith(account: Account, followId: string): number {
  return account.positions
    .filter((item) => item.followId === followId)
    .reduce(
      (sum, item) =>
        sum + (resultOf(item) ?? saleValue(account, item) - item.sizeUsd),
      0,
    )
}

/** True once a trader cost you what you allowed. No new buys after that. */
export function hasLostEnough(account: Account, follow: Follow): boolean {
  const most = follow.maxLossUsd ?? 0
  return most > 0 && resultWith(account, follow.id) <= -most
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

/** Closes a trade for $0, when its coin has no price any more. */
export function writeOff(account: Account, positionId: string, now: string): Account {
  const position = account.positions.find((item) => item.id === positionId)
  if (!position || position.closedAt) return account
  const { coinId, symbol } = position
  const known = account.coins[coinId]
  const gone: Coin = {
    symbol,
    priceUsd: known?.priceUsd ?? position.entryPriceUsd,
    liquidityUsd: 0,
    marketCapUsd: null,
    trail: known?.trail ?? [],
  }
  const closed = sellPosition(
    { ...account, coins: { ...account.coins, [coinId]: gone } },
    positionId,
    now,
    'nobody trades it any more, so you counted it as lost',
  )
  return { ...closed, coins: account.coins }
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
  // Old parts can be dropped from the list, so counting them is not enough.
  const start = positionId + PART
  const last = account.positions.reduce(
    (most, { id }) =>
      id.startsWith(start) ? Math.max(most, Number(id.slice(start.length))) : most,
    0,
  )
  const part = { ...position, id: `${start}${last + 1}`, sizeUsd: soldUsd }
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
    restProfitPct: position.restProfitPct ?? follow?.restProfitPct ?? 0,
    maxMinutes: position.maxMinutes ?? follow?.maxMinutes ?? 0,
    breakEvenPct: position.breakEvenPct ?? follow?.breakEvenPct ?? 0,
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
  const { stopLossPct, trailPct = 0, maxMinutes = 0, breakEvenPct = 0 } = targets
  const change = (saleValue(account, position) / position.sizeUsd - 1) * 100
  // Half was already sold at the target, so the other half may run past it.
  const takeProfitPct = position.halfSold ? 0 : targets.takeProfitPct
  // Without halves any more, your take profit is meant for all that is left.
  const rest = targets.sellHalf ? targets.restProfitPct : targets.takeProfitPct
  const restProfitPct = position.halfSold ? (rest ?? 0) : 0
  if (restProfitPct > 0 && change >= restProfitPct) {
    return { reason: `the other half reached your +${restProfitPct}%` }
  }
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
  if (breakEvenPct > 0 && high && change <= 0) {
    const best = valueAt(position, high * (1 - gapOf(account)))
    if (best >= position.sizeUsd * (1 + breakEvenPct / 100)) {
      return {
        reason: `was up ${breakEvenPct}%, so it was sold before it became a loss`,
      }
    }
  }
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
  follow: Follow,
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
  if (rules.maxTrades.on && open.length >= rules.maxTrades.amount) {
    reasons.push({
      topic: 'too many trades',
      text: `you already have ${open.length} trades open`,
    })
  }
  if (rules.maxPerCoin.on) {
    const inCoin = open
      .filter((item) => item.coinId === coinId)
      .reduce((sum, item) => sum + item.sizeUsd, 0)
    if (inCoin + size > rules.maxPerCoin.amount) {
      const limit = formatCompactUsd(rules.maxPerCoin.amount)
      reasons.push({
        topic: 'coin limit',
        text: `it would pass your ${limit} limit for one coin`,
      })
    }
  }
  if (rules.keepCash.on && account.cashUsd - size < rules.keepCash.amount) {
    reasons.push({
      topic: 'cash kept back',
      text: `it would touch the ${formatCompactUsd(rules.keepCash.amount)} you keep in cash`,
    })
  }
  if (
    rules.maxDayBuys.on &&
    copiesToday(account, now) >= rules.maxDayBuys.amount
  ) {
    reasons.push({
      topic: 'enough for today',
      text: `you already copied ${rules.maxDayBuys.amount} buys in 24 hours`,
    })
  }
  const most = follow.maxDayBuys ?? 0
  if (most > 0 && copiesToday(account, now, follow.id) >= most) {
    reasons.push({
      topic: 'enough from them',
      text: `you already copied ${most} of ${follow.name}'s buys in 24 hours`,
    })
  }
  if (hasLostEnough(account, follow)) {
    reasons.push({
      topic: 'lost enough with them',
      text: `you lost ${formatCompactUsd(follow.maxLossUsd ?? 0)} or more with ${follow.name}`,
    })
  }
  if (rules.dayGain.on && resultToday(account, now) >= rules.dayGain.amount) {
    reasons.push({
      topic: 'good day',
      text: `you made ${formatCompactUsd(rules.dayGain.amount)} today, your stop for a good day`,
    })
  }
  if (rules.hours.on && !isOpenHour(rules.hours, now)) {
    const { from, to } = rules.hours
    reasons.push({
      topic: 'outside your hours',
      text: `you only buy from ${showHour(from)} to ${showHour(to)}`,
    })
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
  if (isDead(coins[coinId])) {
    reasons.push({
      topic: 'empty market',
      text: 'there is almost no money left in its market',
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
  /** They sold it again before koda could copy the buy. */
  soldAgain?: boolean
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
  const isKnown =
    before.activity.some((item) => item.id === activityId) ||
    before.positions.some((item) => item.id === buy.id)
  if (!coin || isKnown) return before
  const account = withSighting(before, follow.id, buy.coinId, now)
  const size = copySize(account, follow, buy.traderBuyUsd)

  const facts: BuyFacts = {
    priceUsd: coin.priceUsd,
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
    follow,
    buy.coinId,
    facts,
    size,
    now,
  )
  if (buy.soldAgain) {
    skipped.unshift({
      topic: 'already sold',
      text: `${follow.name} sold it again right away`,
    })
  }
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
    entryPriceUsd: buyPrice(account, coin, size),
    highPriceUsd: coin.priceUsd,
  }
  return {
    ...next,
    cashUsd: next.cashUsd - size,
    positions: [position, ...next.positions],
  }
}

/** Says so when a buy cannot be copied, because no service has a price yet. */
export function missedBuy(
  account: Account,
  follow: Follow,
  { id, coinId, signature }: Pick<TraderBuy, 'id' | 'coinId' | 'signature'>,
  now: string,
): Account {
  const activityId = `buy-${id}`
  if (account.activity.some((item) => item.id === activityId)) return account
  return addActivity(account, {
    id: activityId,
    at: now,
    outcome: 'skipped',
    traderName: follow.name,
    symbol: shortAddress(coinId),
    amountUsd: 0,
    reasons: [{ topic: 'no price yet', text: 'this coin has no price yet' }],
    coinId,
    signature,
  })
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
  if (!coin || isDead(coin) || checkOwnBuy(account, sizeUsd)) return account

  const position: Position = {
    id,
    followId: YOU,
    traderName: YOU,
    coinId,
    symbol: coin.symbol,
    openedAt: now,
    sizeUsd,
    entryPriceUsd: buyPrice(account, coin, sizeUsd),
    highPriceUsd: coin.priceUsd,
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
