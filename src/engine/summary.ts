import type { Position } from '../types/koda'
import { finishedTrades } from './account'

// How your finished trades went over a stretch of time.

const DAY_MS = 24 * 60 * 60 * 1000

export interface Day {
  /** Midnight at the start of the day, on your own clock. */
  start: number
  resultUsd: number
  trades: number
}

export interface Summary {
  trades: number
  won: number
  resultUsd: number
  /** Null without one. */
  averageWin: number | null
  averageLoss: number | null
  /** Dollars won for every dollar lost. Null when nothing was lost. */
  wonPerLost: number | null
  /** The most you lost from a high point to a low point after it. */
  worstFall: number
  /** The middle time you held a coin, in minutes. */
  holdMinutes: number | null
}

const add = (values: number[]) => values.reduce((sum, value) => sum + value, 0)
const average = (values: number[]) =>
  values.length === 0 ? null : add(values) / values.length

/** Trades that finished in the last days, or all of them. */
export function summarize(
  positions: Position[],
  now: string,
  days: number | null,
): Summary {
  const since = days === null ? -Infinity : Date.parse(now) - days * DAY_MS
  const trades = finishedTrades(positions).filter(
    ({ closedAt }) => Date.parse(closedAt) >= since,
  )
  const results = trades.map((trade) => trade.resultUsd)
  const wins = results.filter((result) => result > 0)
  const losses = results.filter((result) => result < 0)

  let total = 0
  let highest = 0
  let worstFall = 0
  for (const result of [...results].reverse()) {
    total += result
    highest = Math.max(highest, total)
    worstFall = Math.max(worstFall, highest - total)
  }

  const held = trades
    .map(({ openedAt, closedAt }) => Date.parse(closedAt) - Date.parse(openedAt))
    .sort((a, b) => a - b)
  const middle = held[Math.floor(held.length / 2)]
  return {
    trades: trades.length,
    won: wins.length,
    resultUsd: total,
    averageWin: average(wins),
    averageLoss: average(losses),
    wonPerLost: losses.length === 0 ? null : add(wins) / -add(losses),
    worstFall,
    holdMinutes: middle === undefined ? null : middle / 60_000,
  }
}

/** One entry for each of the last days, oldest first, also for empty ones. */
export function resultsByDay(
  positions: Position[],
  now: string,
  days: number,
): Day[] {
  const today = new Date(now)
  const list: Day[] = Array.from({ length: days }, (_, index) => {
    // Counting in dates, because a day can have 23 or 25 hours.
    const start = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (days - 1 - index),
    )
    return { start: start.getTime(), resultUsd: 0, trades: 0 }
  })
  for (const { closedAt, resultUsd } of finishedTrades(positions)) {
    const at = Date.parse(closedAt)
    const day = list.findLast(({ start }) => start <= at)
    if (!day) continue
    day.resultUsd += resultUsd
    day.trades += 1
  }
  return list
}
