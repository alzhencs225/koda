import { afterEach, expect, it, vi } from 'vitest'
import { buyCoin, openPositions, YOU } from '../engine/account'
import { createDefaultState } from '../state/storage'
import type { AppState } from '../types/koda'
import { answer, help, readCommand } from './commands'
import { ownMessages } from './inbox'

const NOW = '2026-12-25T12:00:00.000Z'
const WALLET = '9HUmkxpDV8G9aBRKzaPEgGezpzZrB3zK5bH6z4JKYz9b'
const quotes = vi.hoisted(() => ({ list: {} as Record<string, unknown> }))
vi.mock('../live/services', async (original) => ({
  ...(await original<object>()),
  fetchQuotes: () => Promise.resolve(quotes.list),
}))
afterEach(() => {
  quotes.list = {}
})

const quote = (symbol: string, priceUsd: number) => ({
  symbol,
  priceUsd,
  liquidityUsd: null,
  marketCapUsd: null,
})

/** Holds $50 of bonk and $50 of wif. */
function holding(): AppState {
  const state = createDefaultState()
  const none = { takeProfitPct: 0, stopLossPct: 0 }
  const coins = {
    b: { ...quote('bonk', 1), trail: [1] },
    w: { ...quote('wif', 1), trail: [1] },
  }
  const one = buyCoin({ ...state.practice, coins }, '1', 'b', 50, none, NOW)
  return { ...state, practice: buyCoin(one, '2', 'w', 50, none, NOW) }
}

const say = async (state: AppState, text: string) => {
  const { practice, text: reply } = await answer(state, text, NOW)
  return { state: { ...state, practice }, reply }
}

it('reads commands, also from a group', () => {
  expect(readCommand(' /Sell@my_bot  Bonk ')).toEqual({
    name: 'sell',
    words: ['Bonk'],
  })
  expect(readCommand('status').name).toBe('status')
})

it('sells only the coin you name, at a fresh price', async () => {
  quotes.list = { b: quote('bonk', 2) }
  const { state, reply } = await say(holding(), '/sell BONK')
  expect(openPositions(state.practice).map((item) => item.symbol)).toEqual(['wif'])
  expect(reply).toContain('sold 1 paper trade: +$48')
})

it('keeps what has no fresh price, and says so', async () => {
  const none = await say(holding(), '/sell all')
  expect(openPositions(none.state.practice)).toHaveLength(2)
  expect(none.reply).toContain('nothing was sold')
  quotes.list = { b: quote('bonk', 1) }
  const some = await say(holding(), '/sell all')
  expect(openPositions(some.state.practice)).toHaveLength(1)
  expect(some.reply).toContain('1 had no price')
  expect((await say(holding(), '/sell')).reply).toContain('say which one')
  expect((await say(holding(), '/sell doge')).reply).toContain('no coin like that')
})

it('copies, pauses, resumes and stops', async () => {
  const start = createDefaultState()
  expect((await say(start, '/copy nonsense')).state).toEqual(start)
  expect((await say(start, `/copy ${WALLET} -5`)).state).toEqual(start)
  const copied = await say(start, `/copy ${WALLET} 20`)
  expect(copied.state.practice.follows).toMatchObject([
    { id: WALLET, sizeUsd: 20, active: true },
  ])
  expect((await say(copied.state, `/copy ${WALLET}`)).reply).toContain('already')
  const paused = await say(copied.state, '/pause')
  expect(paused.state.practice.follows[0].active).toBe(false)
  const again = await say(paused.state, '/resume')
  expect(again.state.practice.follows[0].active).toBe(true)
  const stopped = await say(again.state, `/stop ${WALLET}`)
  expect(stopped.state.practice.follows).toEqual([])
})

it('never touches the live account, and answers anything else with help', async () => {
  const state = holding()
  for (const text of ['/status', '/trades', '/traders', 'hello', '']) {
    const { practice, text: reply } = await answer(state, text, NOW)
    expect(practice).toBe(state.practice)
    expect(reply).not.toBe('')
  }
  expect((await answer(state, 'hello', NOW)).text).toBe(help())
  expect((await answer(state, '/trades', NOW)).text).toContain(`from ${YOU}`)
})

it('listens only to your own chat', () => {
  const from = (id: number, text?: string) => ({
    update_id: 1,
    message: { chat: { id }, text },
  })
  expect(
    ownMessages([from(5, 'mine'), from(6, 'stranger'), from(5), { update_id: 2 }], '5'),
  ).toEqual(['mine'])
})
