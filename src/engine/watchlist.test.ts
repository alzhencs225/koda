import { expect, it } from 'vitest'
import { createDefaultState } from '../state/storage'
import { isWatching, MAX_WATCHED, toggleWatch, watchedOf } from './watchlist'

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
