import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RealBook, RealTrade } from '../engine/realPlan'
import { recheck } from './runReal'

// What happens to a real trade that never got an answer.

const saved = vi.hoisted(() => ({ book: null as unknown }))
vi.mock('../state/realBook', () => {
  const change = async (work: (book: RealBook) => RealBook) => {
    saved.book = work(saved.book as RealBook)
  }
  return {
    getBook: () => saved.book,
    refreshBook: async () => saved.book,
    updateBook: change,
    changeTrade: (id: string, next: Partial<RealTrade>) =>
      change((book) => ({
        ...book,
        trades: book.trades.map((item) =>
          item.id === id ? { ...item, ...next } : item,
        ),
      })),
  }
})
vi.mock('../state/store', () => ({ getState: () => ({ rpcUrl: '' }) }))

const MINUTE = 60_000
const START = new Date('2026-12-26T12:00:00.000Z').getTime()
const WALLET = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'

const sale = (minutesAgo: number, more: Partial<RealTrade> = {}): RealTrade => ({
  id: 's',
  at: new Date(START - minutesAgo * MINUTE).toISOString(),
  side: 'sell',
  wallet: WALLET,
  mint: 'm',
  symbol: 'bonk',
  usd: 0,
  status: 'unsure',
  signature: 'sig',
  ...more,
})

/** Runs a recheck with one answer from Solana, without real waiting. */
async function look(trade: RealTrade, answer: unknown, id?: string) {
  saved.book = { agreed: true, maxTradeUsd: 5, maxDayUsd: 20, trades: [trade] }
  const fetched = vi.fn(async () =>
    answer === 'down'
      ? new Response('', { status: 503 })
      : Response.json({ result: { value: [answer] } }),
  )
  vi.stubGlobal('fetch', fetched)
  const done = recheck(id)
  await vi.runAllTimersAsync()
  await done
  const [{ status, note }] = (saved.book as RealBook).trades
  return { status, note, asked: fetched.mock.calls.length }
}

beforeEach(() => {
  vi.useFakeTimers({ now: START })
  vi.stubGlobal('navigator', {
    locks: {
      request: (_: string, __: object, work: (lock: object) => unknown) =>
        Promise.resolve(work({})),
    },
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('frees a sale that solana never saw, so you can sell again', async () => {
  const { status, note } = await look(sale(10), null)
  expect(status).toBe('failed')
  expect(note).toContain('never reached solana')
})

it('stays unsure while it could still arrive, or nobody can say', async () => {
  expect((await look(sale(2), null)).status).toBe('unsure')
  expect((await look(sale(10), 'down')).status).toBe('unsure')
  // Some connections forget old trades, so only you can decide about those.
  expect((await look(sale(600), null, 's')).status).toBe('unsure')
})

it('leaves very old ones and finished ones alone', async () => {
  expect((await look(sale(600), null)).asked).toBe(0)
  expect((await look(sale(10, { status: 'done' }), null)).asked).toBe(0)
})

it('says so when solana refused it', async () => {
  const { status, note } = await look(sale(10), { err: 'slippage' })
  expect(status).toBe('failed')
  expect(note).toContain('refused')
})

it('asks you after a page closed while the wallet was open', async () => {
  const waiting = { status: 'asking' as const, signature: undefined }
  expect((await look(sale(1, waiting), null)).status).toBe('asking')
  expect((await look(sale(10, waiting), null)).status).toBe('unsure')
})
