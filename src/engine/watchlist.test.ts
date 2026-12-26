import { expect, it } from 'vitest'
import { createDefaultState, isAppState } from '../state/storage'
import {
  alertCoins,
  isWatching,
  MAX_WATCHED,
  ringAlerts,
  setPriceAlert,
  toggleWatch,
  watchedOf,
} from './watchlist'

const AT = '2026-12-25T12:00:00.000Z'
const coin = (id: string, priceUsd = 2) => ({ id, symbol: id, priceUsd })

it('adds a coin with its price, and takes it off again', () => {
  const start = createDefaultState()
  const added = toggleWatch(start, coin('bonk'), AT)
  expect(watchedOf(added)).toEqual([
    { id: 'bonk', symbol: 'bonk', fromUsd: 2, since: AT },
  ])
  expect(isWatching(added, 'bonk')).toBe(true)
  expect(watchedOf(toggleWatch(added, coin('bonk'), AT))).toEqual([])
})

it('stops at the most it can ask for at once, and needs a price', () => {
  let state = createDefaultState()
  for (let i = 0; i < MAX_WATCHED + 5; i += 1) {
    state = toggleWatch(state, coin(`c${i}`), AT)
  }
  expect(watchedOf(state)).toHaveLength(MAX_WATCHED)
  expect(watchedOf(toggleWatch(createDefaultState(), coin('x', 0), AT))).toEqual([])
})

it('rings each price alert once, and keeps the other one', () => {
  const watched = toggleWatch(createDefaultState(), coin('bonk'), AT)
  expect(alertCoins(watched)).toEqual([])
  const set = setPriceAlert(watched, 'bonk', { aboveUsd: 3, belowUsd: 1 })
  expect(alertCoins(set)).toEqual(['bonk'])
  expect(isAppState(set)).toBe(true)

  // Nothing happened, or there is no price.
  expect(ringAlerts(set, { bonk: { priceUsd: 2 } })).toEqual({ state: set, hits: [] })
  expect(ringAlerts(set, {}).state).toBe(set)
  expect(ringAlerts(set, { bonk: { priceUsd: 0 } }).hits).toEqual([])

  const rose = ringAlerts(set, { bonk: { priceUsd: 3 } })
  expect(rose.hits).toEqual([
    { id: 'bonk', symbol: 'bonk', side: 'above', priceUsd: 3 },
  ])
  expect(ringAlerts(rose.state, { bonk: { priceUsd: 4 } }).hits).toEqual([])
  const fell = ringAlerts(rose.state, { bonk: { priceUsd: 0.5 } })
  expect(fell.hits).toMatchObject([{ side: 'below' }])
  expect(alertCoins(fell.state)).toEqual([])
})

it('has no alert for a coin you do not watch, and takes one off again', () => {
  const start = createDefaultState()
  expect(setPriceAlert(start, 'bonk', { aboveUsd: 3 })).toBe(start)
  const watched = toggleWatch(start, coin('bonk'), AT)
  const set = setPriceAlert(watched, 'bonk', { aboveUsd: 3 })
  expect(setPriceAlert(set, 'bonk', {})).toEqual(watched)
})
