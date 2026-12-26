import type { ActivityItem } from '../types/koda'
import { COPY_GAP, isDead } from './account'

// Looks back at the buys your rules skipped: what did those coins do after it?

export interface SkippedCoin {
  coinId: string
  symbol: string
  /** The price when koda skipped it for the first time. */
  priceUsd: number
  topics: string[]
}

/** Each coin once, from the first time it was skipped. Newest first. */
export function skippedCoins(activity: ActivityItem[]): SkippedCoin[] {
  const coins = new Map<string, SkippedCoin>()
  for (const { outcome, coinId, symbol, facts, reasons } of activity) {
    const priceUsd = facts?.priceUsd
    if (outcome !== 'skipped' || !coinId || !priceUsd) continue
    // The list is newest first, so a later round here is an earlier skip.
    coins.set(coinId, {
      coinId,
      symbol,
      priceUsd,
      topics: [...new Set(reasons.map((reason) => reason.topic))],
    })
  }
  return [...coins.values()]
}

export interface SkipResult {
  /** The rule, or null for all of them together. */
  topic: string | null
  coins: number
  higher: number
  /** The middle change in percent, so one lucky coin does not decide. */
  middlePct: number
}

export interface SkipLook {
  all: SkipResult
  /** The rules that skipped the most coins first. */
  byRule: SkipResult[]
  /** Coins without a price now. Many of those are dead. */
  unknown: number
}

interface Quote {
  priceUsd: number
  liquidityUsd: number | null
}

/** What buying then and selling now would have made, in percent. */
function changeOf(coin: SkippedCoin, now: Quote): number {
  // Nobody can sell in an empty market, whatever the price says.
  if (isDead(now)) return -100
  const back = now.priceUsd * (1 - COPY_GAP)
  return (back / (coin.priceUsd * (1 + COPY_GAP)) - 1) * 100
}

function sumUp(topic: string | null, changes: number[]): SkipResult {
  const sorted = [...changes].sort((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  return {
    topic,
    coins: sorted.length,
    higher: sorted.filter((change) => change > 0).length,
    middlePct:
      sorted.length % 2 === 1
        ? sorted[half]
        : (sorted[half - 1] + sorted[half]) / 2,
  }
}

/** Null when no skipped coin has a price now. */
export function lookBack(
  coins: SkippedCoin[],
  quotes: Record<string, Quote>,
): SkipLook | null {
  const known = coins.flatMap((coin) => {
    const quote = quotes[coin.coinId]
    return quote ? [{ ...coin, change: changeOf(coin, quote) }] : []
  })
  if (known.length === 0) return null
  const topics = new Set(known.flatMap((coin) => coin.topics))
  return {
    all: sumUp(null, known.map((coin) => coin.change)),
    byRule: [...topics]
      .map((topic) =>
        sumUp(
          topic,
          known
            .filter((coin) => coin.topics.includes(topic))
            .map((coin) => coin.change),
        ),
      )
      .sort((a, b) => b.coins - a.coins),
    unknown: coins.length - known.length,
  }
}
