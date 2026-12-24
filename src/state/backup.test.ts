import { expect, it } from 'vitest'
import { practiceStep } from '../engine/practice'
import { makeBackup, readBackup } from './backup'
import { createDefaultState } from './storage'

it('brings a backup back, paused and without the rpc address', () => {
  const state = createDefaultState()
  state.rpcUrl = 'https://example.com/private'
  state.practice = {
    ...practiceStep(state.practice, new Date().toISOString()),
    autopilot: true,
  }

  const text = makeBackup(state)
  expect(text).not.toContain('example.com')
  expect(readBackup(text, 'https://mine.example')).toEqual({
    ...state,
    rpcUrl: 'https://mine.example',
    practice: { ...state.practice, autopilot: false },
  })
})

it('refuses files that are not a koda backup', () => {
  expect(readBackup('hello', '')).toBeNull()
  expect(readBackup('{"version":1}', '')).toBeNull()
  const broken = { ...createDefaultState(), live: { cashUsd: -5 } }
  expect(readBackup(JSON.stringify(broken), '')).toBeNull()
})
