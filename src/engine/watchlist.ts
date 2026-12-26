import type { AppState, WatchedCoin } from '../types/koda'

// Coins you keep an eye on without buying them.

/** One request covers this many prices. */
export const MAX_WATCHED = 30
/** Limits for a price alert, in percent. */
export const MAX_RISE_PCT = 100_000
export const MAX_FALL_PCT = 99

export const watchedOf = (state: AppState): WatchedCoin[] =>
  state.watching ?? []

export const isWatching = (state: AppState, id: string) =>
  watchedOf(state).some((coin) => coin.id === id)

/** Adds a coin, newest first, or takes it off again. */
export function toggleWatch(
  state: AppState,
  coin: { id: string; symbol: string; priceUsd: number },
  now: string,
): AppState {
  const list = watchedOf(state)
  if (isWatching(state, coin.id)) {
    return { ...state, watching: list.filter((item) => item.id !== coin.id) }
  }
  if (list.length >= MAX_WATCHED || !(coin.priceUsd > 0)) return state
  const added: WatchedCoin = {
    id: coin.id,
    symbol: coin.symbol,
    fromUsd: coin.priceUsd,
    since: now,
  }
  return { ...state, watching: [added, ...list] }
}

// ------------------------------------------------------------ price alerts

type Levels = Pick<WatchedCoin, 'aboveUsd' | 'belowUsd'>

/** The coin with these levels and no others. */
function withLevels(coin: WatchedCoin, { aboveUsd, belowUsd }: Levels) {
  const { id, symbol, fromUsd, since } = coin
  return {
    id,
    symbol,
    fromUsd,
    since,
    ...(aboveUsd !== undefined && { aboveUsd }),
    ...(belowUsd !== undefined && { belowUsd }),
  }
}

/** Replaces the alert of a coin you watch. Without levels it is gone. */
export function setPriceAlert(
  state: AppState,
  id: string,
  levels: Levels,
): AppState {
  if (!isWatching(state, id)) return state
  return {
    ...state,
    watching: watchedOf(state).map((coin) =>
      coin.id === id ? withLevels(coin, levels) : coin,
    ),
  }
}

/** The coins whose price has to be looked at. */
export const alertCoins = (state: AppState): string[] =>
  watchedOf(state)
    .filter((coin) => coin.aboveUsd !== undefined || coin.belowUsd !== undefined)
    .map((coin) => coin.id)

export interface PriceHit {
  id: string
  symbol: string
  side: 'above' | 'below'
  priceUsd: number
}

/** Finds the levels that were reached, and takes them off so they ring once. */
export function ringAlerts(
  state: AppState,
  quotes: Record<string, { priceUsd: number }>,
): { state: AppState; hits: PriceHit[] } {
  const hits: PriceHit[] = []
  const watching = watchedOf(state).map((coin) => {
    const priceUsd = quotes[coin.id]?.priceUsd
    if (!priceUsd) return coin
    const { id, symbol, aboveUsd, belowUsd } = coin
    const above = aboveUsd !== undefined && priceUsd >= aboveUsd
    const below = belowUsd !== undefined && priceUsd <= belowUsd
    if (!above && !below) return coin
    hits.push({ id, symbol, side: above ? 'above' : 'below', priceUsd })
    return withLevels(coin, {
      aboveUsd: above ? undefined : aboveUsd,
      belowUsd: below ? undefined : belowUsd,
    })
  })
  return hits.length === 0 ? { state, hits } : { state: { ...state, watching }, hits }
}
