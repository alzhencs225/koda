import { beforeEach, expect, it, vi } from 'vitest'
import { saveFollow } from '../engine/account'
import { practiceStep } from '../engine/practice'
import {
  createDefaultState,
  loadState,
  saveState,
  STORAGE_KEY,
} from './storage'
import { vault } from './vault'

const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  vi.spyOn(vault, 'getItem').mockImplementation((key) => store.get(key) ?? null)
  vi.spyOn(vault, 'setItem').mockImplementation(
    (key, value) => void store.set(key, value),
  )
})

it('starts from the defaults on a first visit', () => {
  expect(loadState()).toEqual({ state: createDefaultState(), damaged: false })
})

it('restores a used state exactly', () => {
  const state = createDefaultState()
  state.practice = saveFollow(state.practice, {
    id: 'sample-juno',
    name: 'juno',
    active: true,
    sizeMode: 'match',
    sizeUsd: 25,
    sizePct: 10,
    exitMode: 'mirror',
    takeProfitPct: 50,
    stopLossPct: 25,
  })
  for (let i = 0; i < 80; i += 1) {
    state.practice = practiceStep(state.practice, new Date().toISOString())
  }
  saveState(state)
  // Saving drops fields that are undefined, which toEqual treats the same.
  expect(loadState()).toEqual({ state, damaged: false })
})

it.each([
  ['broken text', '{oops'],
  ['the wrong shape', '{"version":6}'],
  ['null', 'null'],
  ['an unknown version', JSON.stringify({ ...createDefaultState(), version: 9 })],
  ['a bad account', JSON.stringify({ ...createDefaultState(), live: {} })],
])('uses the defaults for %s', (_name, raw) => {
  store.set(STORAGE_KEY, raw)
  // The old text stays within reach, so it can be rescued.
  expect(loadState()).toEqual({
    state: createDefaultState(),
    damaged: true,
    raw,
  })
})

it('reports a failed save instead of crashing', () => {
  vi.spyOn(vault, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  expect(saveState(createDefaultState())).toBe(false)
})

it('keeps your trades when an older version saved them', () => {
  const { practice, live, ...rest } = createDefaultState()
  const old = (account: typeof practice) => {
    const { neverBuy: _list, rules, ...others } = account
    const { lossStreak: _a, cooldown: _b, skipUnsafe: _c, ...known } = rules
    return { ...others, cashUsd: 777, rules: known }
  }
  const saved = { ...rest, version: 4, practice: old(practice), live: old(live) }
  store.set('koda_state_v4', JSON.stringify(saved))
  const { state, damaged } = loadState()
  expect(damaged).toBe(false)
  expect(state.practice.cashUsd).toBe(777)
  expect(state.practice.rules).toEqual(practice.rules)
  expect(state.practice.neverBuy).toEqual([])
})

it('leaves out one bad trade and keeps the rest', () => {
  const state = createDefaultState()
  const trade = {
    id: 'a',
    followId: 'you',
    traderName: 'you',
    coinId: 'mint',
    symbol: 'bonk',
    openedAt: '2026-12-25T00:00:00.000Z',
    sizeUsd: 50,
    entryPriceUsd: 1,
  }
  state.practice.cashUsd = 777
  state.practice.positions = [
    trade,
    { ...trade, id: 'b', openedAt: 'soon' },
    { ...trade, id: 'c', coinId: 'constructor' },
    { ...trade, id: 'd', entryPriceUsd: -1 },
  ]
  store.set(STORAGE_KEY, JSON.stringify(state))
  const loaded = loadState()
  expect(loaded.damaged).toBe(false)
  expect(loaded.dropped).toBe(3)
  expect(loaded.state.practice.cashUsd).toBe(777)
  expect(loaded.state.practice.positions.map((item) => item.id)).toEqual(['a'])
})

it('forgets a price that makes no sense, without losing the account', () => {
  const state = createDefaultState()
  state.practice.cashUsd = 777
  state.practice.coins = {
    mint: { symbol: 'x', priceUsd: 1, liquidityUsd: -5, marketCapUsd: null, trail: [] },
  }
  store.set(STORAGE_KEY, JSON.stringify(state))
  const { state: loaded, damaged } = loadState()
  expect(damaged).toBe(false)
  expect(loaded.practice.cashUsd).toBe(777)
  expect(loaded.practice.coins).toEqual({})
})

it.each(['http://rpc.example.com', 'javascript:alert(1)', 'https://a:b@rpc.example.com'])(
  'never uses the saved connection %s',
  (rpcUrl) => {
    store.set(STORAGE_KEY, JSON.stringify({ ...createDefaultState(), rpcUrl }))
    expect(loadState().state.rpcUrl).toBe('')
  },
)

it('keeps notes and watched coins, and leaves out odd ones', () => {
  const state = createDefaultState()
  const coin = { id: 'mint', symbol: 'x', fromUsd: 1, since: '2026-12-25T00:00:00Z' }
  state.watching = [coin, { ...coin, id: 'b', since: 'soon' }]
  store.set(STORAGE_KEY, JSON.stringify(state))
  const loaded = loadState()
  expect(loaded.state.watching).toEqual([coin])
  expect(loaded.dropped).toBe(1)
})
