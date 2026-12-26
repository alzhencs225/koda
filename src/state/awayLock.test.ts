import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RealTrade } from '../engine/realPlan'
import { isTrading, readAway, shouldLock, watchAway } from './awayLock'

const saved = vi.hoisted(() => ({ away: '5', mode: 'password', flush: vi.fn() }))
vi.mock('./vault', () => ({
  vault: {
    getItem: (name: string) => (name === 'koda_away' ? saved.away : null),
    setItem: () => {},
  },
  vaultMode: () => saved.mode,
  flushVault: saved.flush,
  onVaultChange: () => {},
  refresh: async () => {},
}))

const MINUTE = 60_000
const reload = vi.fn()
let page: EventTarget

beforeEach(() => {
  vi.useFakeTimers()
  saved.away = '5'
  saved.mode = 'password'
  saved.flush.mockReset().mockResolvedValue(undefined)
  reload.mockClear()
  page = new EventTarget()
  vi.stubGlobal('location', { reload })
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
  vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('reads only the choices koda offers', () => {
  expect(readAway('15')).toBe(15)
  for (const odd of [null, '', '1', '-5', 'NaN', '1e9']) expect(readAway(odd)).toBe(0)
  expect(shouldLock(60 * MINUTE, 0)).toBe(false)
})

it('locks after the quiet time, and saves first', async () => {
  const stop = watchAway()
  await vi.advanceTimersByTimeAsync(4 * MINUTE)
  page.dispatchEvent(new Event('keydown'))
  await vi.advanceTimersByTimeAsync(4 * MINUTE)
  expect(reload).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(2 * MINUTE)
  expect(saved.flush).toHaveBeenCalledOnce()
  expect(reload).toHaveBeenCalledOnce()
  stop()
})

it('locks when a computer wakes up, before the first move counts', async () => {
  const stop = watchAway()
  // Asleep: the clock moves on, but no timer runs.
  vi.setSystemTime(Date.now() + 30 * MINUTE)
  page.dispatchEvent(new Event('pointermove'))
  await vi.advanceTimersByTimeAsync(0)
  expect(reload).toHaveBeenCalledOnce()
  stop()
})

it('stays open without a login, when turned off, and after stopping', async () => {
  saved.mode = 'device'
  const first = watchAway()
  await vi.advanceTimersByTimeAsync(20 * MINUTE)
  first()
  saved.mode = 'password'
  saved.away = '0'
  const second = watchAway()
  await vi.advanceTimersByTimeAsync(20 * MINUTE)
  second()
  saved.away = '5'
  await vi.advanceTimersByTimeAsync(20 * MINUTE)
  expect(reload).not.toHaveBeenCalled()
})

it('waits for a real trade, but not forever', () => {
  const at = '2026-12-25T10:00:00.000Z'
  const now = Date.parse(at)
  const trades = (status: string) => [{ status, at }] as RealTrade[]
  expect(isTrading(now + MINUTE, trades('asking'))).toBe(true)
  expect(isTrading(now + MINUTE, trades('done'))).toBe(false)
  expect(isTrading(now + 11 * MINUTE, trades('asking'))).toBe(false)
})
