import type { AppState, WatchedCoin } from '../types/koda'

// Coins you keep an eye on without buying them.

/** One request covers this many prices. */
export const MAX_WATCHED = 30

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
