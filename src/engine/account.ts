import type {
  Account,
  ActivityItem,
  BuyFacts,
  Coin,
  Follow,
  Position,
  Reason,
} from '../types/koda'
import { formatCompactUsd } from '../utils/format'
import { checkCoinRules, DEFAULT_RULES } from './rules'

// What an account can do. Practice and live mode both use these functions.

export const STARTING_CASH_USD = 1_000
export const MAX_ACTIVITY = 100
export const MAX_HISTORY = 240
export const MAX_TRAIL = 40

/**
 * A copy always lands after the original, usually at a worse price. Every
 * copied buy costs this much more, and every sale returns this much less.
 */
export const COPY_GAP = 0.01

const DAY_MS = 24 * 60 * 60 * 1000

export function createAccount(): Account {
  return {
    autopilot: false,
    cashUsd: STARTING_CASH_USD,
    follows: [],
    rules: DEFAULT_RULES,
    positions: [],
    activity: [],
    history: [],
    coins: {},
    tick: 0,
    holdings: [],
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

export function recordValue(account: Account, now: string): Account {
  const point = { at: now, valueUsd: totalValue(account) }
  return {
    ...account,
    history: [...account.history, point].slice(-MAX_HISTORY),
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
      positions: account.positions.map((item) =>
        item.id === positionId
          ? { ...item, exitPriceUsd, closedAt: now }
          : item,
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

/** Sells anything that reached its take profit or stop loss. */
export function applyTargets(account: Account, now: string): Account {
  return openPositions(account).reduce((current, position) => {
    const follow = current.follows.find((item) => item.id === position.followId)
    if (!follow) return current

    const change =
      (saleValue(current, position) / position.sizeUsd - 1) * 100
    if (follow.takeProfitPct > 0 && change >= follow.takeProfitPct) {
      const reason = `reached your +${follow.takeProfitPct}% take profit`
      return sellPosition(current, position.id, now, reason)
    }
    if (follow.stopLossPct > 0 && change <= -follow.stopLossPct) {
      const reason = `reached your -${follow.stopLossPct}% stop loss`
      return sellPosition(current, position.id, now, reason)
    }
    return current
  }, account)
}

/** The trader sold. Sells your copy too, unless you chose to decide. */
export function traderSold(
  account: Account,
  follow: Follow,
  coinId: string,
  now: string,
  signature?: string,
): Account {
  if (follow.exitMode === 'manual') return account
  return openPositions(account)
    .filter((item) => item.followId === follow.id && item.coinId === coinId)
    .reduce(
      (current, item) =>
        sellPosition(current, item.id, now, `${follow.name} sold`, signature),
      account,
    )
}

// ------------------------------------------------------------------ Buying

/** Every reason to skip this buy: coin rules first, then account limits. */
function reasonsToSkip(
  account: Account,
  follow: Follow,
  coinId: string,
  facts: BuyFacts,
  now: string,
): Reason[] {
  const { rules, coins } = account
  const open = openPositions(account)
  const reasons = checkCoinRules(facts, rules)

  if (rules.skipRebuys && open.some((item) => item.coinId === coinId)) {
    reasons.push({
      topic: 'already held',
      text: `you already hold ${coins[coinId].symbol}`,
    })
  }
  if (rules.maxOpen.on) {
    const spent = open.reduce((sum, item) => sum + item.sizeUsd, 0)
    if (spent + follow.sizeUsd > rules.maxOpen.amountUsd) {
      const limit = formatCompactUsd(rules.maxOpen.amountUsd)
      reasons.push({
        topic: 'open trade limit',
        text: `it would pass your ${limit} limit for open trades`,
      })
    }
  }
  if (
    rules.dailyLoss.on &&
    lossToday(account, now) >= rules.dailyLoss.amountUsd
  ) {
    const limit = formatCompactUsd(rules.dailyLoss.amountUsd)
    reasons.push({
      topic: 'daily loss limit',
      text: `you reached your ${limit} daily loss limit`,
    })
  }
  if (account.cashUsd < follow.sizeUsd) {
    reasons.push({ topic: 'not enough cash', text: 'not enough cash left' })
  }
  return reasons
}

export interface TraderBuy {
  /** Unique for this buy, so the same one is never copied twice. */
  id: string
  coinId: string
  traderBuyUsd: number
  signature?: string
}

/** The trader bought a coin that is already in account.coins. */
export function traderBought(
  account: Account,
  follow: Follow,
  buy: TraderBuy,
  now: string,
): Account {
  const coin = account.coins[buy.coinId]
  const activityId = `buy-${buy.id}`
  if (!coin || account.activity.some((item) => item.id === activityId)) {
    return account
  }

  const facts: BuyFacts = {
    liquidityUsd: coin.liquidityUsd,
    marketCapUsd: coin.marketCapUsd,
    traderBuyUsd: buy.traderBuyUsd,
  }
  const skipped = reasonsToSkip(account, follow, buy.coinId, facts, now)
  const copied = skipped.length === 0
  const next = addActivity(account, {
    id: activityId,
    at: now,
    outcome: copied ? 'copied' : 'skipped',
    traderName: follow.name,
    symbol: coin.symbol,
    amountUsd: copied ? follow.sizeUsd : 0,
    reasons: copied
      ? [{ topic: 'copied', text: 'passed all of your rules' }]
      : skipped,
    facts,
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
    sizeUsd: follow.sizeUsd,
    entryPriceUsd: coin.priceUsd * (1 + COPY_GAP),
  }
  return {
    ...next,
    cashUsd: next.cashUsd - follow.sizeUsd,
    positions: [position, ...next.positions],
  }
}

// ----------------------------------------------------------------- Follows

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
    cursors,
  }
}

function addActivity(account: Account, item: ActivityItem): Account {
  return {
    ...account,
    activity: [item, ...account.activity].slice(0, MAX_ACTIVITY),
  }
}
