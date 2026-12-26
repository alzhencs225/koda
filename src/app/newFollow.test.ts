import { beforeEach, expect, it } from 'vitest'
import { createDefaultState } from '../state/storage'
import { getState, update } from '../state/store'
import { choosePlan } from './chosenPlan'
import { newFollow, startCopying } from './newFollow'

beforeEach(() => update(() => createDefaultState()))

it('starts autopilot with the first trader, but never with real money', () => {
  startCopying('practice', newFollow('practice', 'a', 'anna'))
  expect(getState().practice.autopilot).toBe(true)
  update((state) => ({
    ...state,
    practice: { ...state.practice, autopilot: false },
  }))
  // You switched it off, so a second trader leaves it off.
  startCopying('practice', newFollow('practice', 'b', 'ben'))
  expect(getState().practice.autopilot).toBe(false)
  expect(getState().practice.follows).toHaveLength(2)

  startCopying('live', newFollow('live', 'a', 'anna'))
  expect(getState().live.autopilot).toBe(false)
})

it('fills in the selling plan you picked in a report', () => {
  choosePlan('c', { takeProfitPct: 100, stopLossPct: 25, sellHalf: true })
  expect(newFollow('practice', 'c', 'cleo')).toMatchObject({
    takeProfitPct: 100,
    stopLossPct: 25,
    sellHalf: true,
  })
  expect(newFollow('live', 'c', 'cleo').sellHalf).toBe(false)
  expect(newFollow('practice', 'd', 'dan').takeProfitPct).not.toBe(100)
})
