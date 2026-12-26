import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_RULES } from '../engine/rules'
import { readPrefs } from './prefs'
import {
  applySetup,
  makeSetup,
  MAX_SETS,
  readSetup,
  removeSet,
  saveSet,
  setsOf,
  weakerThan,
} from './setup'
import { createDefaultState, fillIn, isAppState } from './storage'
import { vault } from './vault'

beforeAll(() => {
  vi.spyOn(vault, 'getItem').mockReturnValue(null)
})

const encode = (value: unknown) => {
  const letters = Array.from(
    new TextEncoder().encode(JSON.stringify(value)),
    (byte) => String.fromCharCode(byte),
  ).join('')
  return `koda1.${btoa(letters).replaceAll('+', '-').replaceAll('/', '_')}`
}

const setup = {
  rules: { ...DEFAULT_RULES, maxTrades: { on: true, amount: 4 } },
  neverBuy: ['rugcoin', 'münze'],
}

describe('a code with rules', () => {
  it('comes back the same', () => {
    expect(readSetup(makeSetup(setup))).toEqual(setup)
  })

  it('survives line breaks from a chat', () => {
    const code = makeSetup(setup)
    expect(readSetup(`${code.slice(0, 40)}\n ${code.slice(40)}`)).toEqual(setup)
  })

  it('holds nothing but rules and names', () => {
    const { practice } = createDefaultState()
    const code = makeSetup({ ...practice, ...setup })
    const text = atob(code.slice(6).replaceAll('-', '+').replaceAll('_', '/'))
    expect(Object.keys(JSON.parse(text))).toEqual(['rules', 'neverBuy'])
  })

  it.each([
    ['nothing', ''],
    ['other text', 'hello there'],
    ['a cut code', makeSetup(setup).slice(0, 60)],
    ['no rules', encode({ neverBuy: [] })],
    ['a list', encode([])],
    ['a text as amount', encode({ rules: { maxOpen: { on: true, amount: '5' } } })],
    ['a minus', encode({ rules: { maxOpen: { on: true, amount: -5 } } })],
    ['an hour that is none', encode({ rules: { hours: { on: true, from: 1, to: 99 } } })],
    ['a rule that is null', encode({ rules: { hours: null } })],
    ['far too much', `koda1.${'A'.repeat(50_000)}`],
  ])('refuses %s', (_name, code) => {
    expect(readSetup(code)).toBeNull()
  })

  it('leaves out everything it does not know', () => {
    const found = readSetup(
      encode({
        rules: { evil: 1, maxOpen: { on: true, amount: 5, evil: 1 } },
        neverBuy: ['ok\u202e', 5, '', 'ok'],
        rpcUrl: 'https://evil.example',
        follows: [],
      }),
    )!
    expect(Object.keys(found)).toEqual(['rules', 'neverBuy'])
    expect(found.rules).not.toHaveProperty('evil')
    expect(found.rules.maxOpen).toEqual({ on: true, amount: 5 })
    expect(found.neverBuy).toEqual(['ok'])
  })

  it('cannot change how objects work', () => {
    const text = '{"rules":{"__proto__":{"polluted":true}},"neverBuy":[]}'
    const found = readSetup(`koda1.${btoa(text)}`)!
    expect(found.rules).not.toHaveProperty('polluted')
    expect({}).not.toHaveProperty('polluted')
  })
})

it('says which limits other rules would loosen', () => {
  const careful = { ...DEFAULT_RULES, skipUnsafe: true }
  const loose = {
    ...careful,
    skipUnsafe: false,
    maxOpen: { on: true, amount: careful.maxOpen.amount * 2 },
    dailyLoss: { on: false, amount: 1 },
  }
  const now = {
    ...careful,
    maxOpen: { ...careful.maxOpen, on: true },
    dailyLoss: { on: true, amount: 50 },
  }
  expect(weakerThan(loose, now)).toEqual([
    'the check for coins their maker controls',
    'your limit for open trades',
    'your daily loss limit',
  ])
  expect(weakerThan(now, now)).toEqual([])
})

it('never takes a coin off your never list', () => {
  const { practice } = createDefaultState()
  const next = applySetup({ ...practice, neverBuy: ['mine'] }, setup)
  expect(next.neverBuy).toEqual(['mine', 'rugcoin', 'münze'])
  expect(next.cashUsd).toBe(practice.cashUsd)
})

describe('your own sets', () => {
  it('saves, replaces and removes them', () => {
    let state = saveSet(createDefaultState(), ' Night ', setup)
    state = saveSet(state, 'night', { ...setup, neverBuy: [] })
    expect(setsOf(state)).toMatchObject([{ name: 'night', neverBuy: [] }])
    expect(isAppState(JSON.parse(JSON.stringify(state)))).toBe(true)
    expect(setsOf(removeSet(state, 'night'))).toEqual([])
  })

  it('stops at the limit', () => {
    let state = createDefaultState()
    for (let i = 0; i < MAX_SETS + 5; i += 1) {
      state = saveSet(state, `set ${i}`, setup)
    }
    expect(setsOf(state)).toHaveLength(MAX_SETS)
  })

  it('gets rules that did not exist when it was saved', () => {
    const state = saveSet(createDefaultState(), 'old', setup)
    const { hours: _hours, ...known } = setup.rules
    const old = { ...state, ruleSets: [{ ...setsOf(state)[0], rules: known }] }
    expect(isAppState(old)).toBe(false)
    expect(isAppState(fillIn(old))).toBe(true)
  })
})

describe('your look', () => {
  it('starts normal, and keeps what it knows', () => {
    const normal = readPrefs(null)
    expect(normal.accent).toBe('yellow')
    expect(readPrefs('{"accent":"blue","size":"large"}')).toEqual({
      ...normal,
      accent: 'blue',
      size: 'large',
    })
  })

  it.each(['{oops', 'null', '[]', '{"accent":"url(evil)"}', '{"accent":["blue"]}'])(
    'goes back to normal for %s',
    (text) => expect(readPrefs(text)).toEqual(readPrefs(null)),
  )
})
