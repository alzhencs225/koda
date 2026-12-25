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
  expect(loadState()).toEqual({ state: createDefaultState(), damaged: true })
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
