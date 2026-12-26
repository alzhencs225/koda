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

it('buys a coin, or waits for a lower price', async () => {
  const start = createDefaultState()
  quotes.list = { [WALLET]: quote('bonk', 10) }
  const bought = await say(start, `/buy ${WALLET} 20`)
  expect(openPositions(bought.state.practice)).toMatchObject([
    { symbol: 'bonk', sizeUsd: 20, stopLossPct: 50 },
  ])
  const waiting = await say(start, `/buy ${WALLET} 20 -10%`)
  expect(waiting.state.practice.orders).toMatchObject([
    { sizeUsd: 20, priceUsd: 9 },
  ])
  expect((await say(waiting.state, '/trades')).reply).toContain('waiting: bonk')
  const dropped = await say(waiting.state, '/cancel')
  expect(dropped.state.practice.orders).toEqual([])
})

it('refuses buys that make no sense', async () => {
  const start = createDefaultState()
  quotes.list = { [WALLET]: { ...quote('dead', 1), liquidityUsd: 3 } }
  for (const text of [
    '/buy',
    `/buy ${WALLET}`,
    `/buy ${WALLET} 5000`,
    `/buy ${WALLET} lots`,
    `/buy ${WALLET} 20 -100%`,
  ]) {
    expect((await say(start, text)).state).toEqual(start)
  }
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

it('sets, lists and drops price alerts', async () => {
  let state = createDefaultState()
  const write = async (text: string) => {
    const { practice, watching, text: reply } = await answer(state, text, NOW)
    state = { ...state, practice, ...(watching && { watching }) }
    return reply
  }
  expect(await write('/alerts')).toContain('no price alerts')
  expect(await write(`/alert ${WALLET} +50%`)).toContain('no price')

  quotes.list = { [WALLET]: quote('bonk', 2) }
  for (const bad of ['', ` ${WALLET}`, ` ${WALLET} -100%`, ` ${WALLET} 5% 6%`, ` ${WALLET} x`, ' bonk 5%']) {
    expect(await write(`/alert${bad}`)).toContain('try /alert')
  }
  expect(state.watching).toBeUndefined()

  expect(await write(`/alert ${WALLET} +50% -20%`)).toContain('above $3.00 or below $1.60')
  expect(state.watching).toMatchObject([{ id: WALLET, aboveUsd: 3, belowUsd: 1.6 }])
  // The name is enough once it is on the list, and a new alert replaces the old.
  expect(await write('/alert BONK -50%')).toContain('below $1.00')
  expect(await write('/alerts')).toBe('bonk: below $1.00')
  expect(await write('/alert bonk off')).toContain('no more alerts')
  expect(await write('/alert bonk off')).toContain('there was no alert')
  expect(state.watching).toHaveLength(1)
  expect(state.practice).toEqual(createDefaultState().practice)
})

it('looks back at the coins your rules skipped', async () => {
  const state = createDefaultState()
  expect((await say(state, '/skips')).reply).toContain('no skipped coins')
  const skipped = (coinId: string) => ({
    id: coinId,
    at: NOW,
    outcome: 'skipped' as const,
    traderName: 'anna',
    symbol: coinId,
    amountUsd: 0,
    coinId,
    reasons: [{ topic: 'price ran away', text: 'too late' }],
    facts: { ...quote('x', 1), traderBuyUsd: 5, chasePct: 50 },
  })
  const practice = { ...state.practice, activity: [skipped('b'), skipped('w')] }
  const waiting = { ...state, practice }
  expect((await say(waiting, '/skips')).reply).toContain('probably dead')
  quotes.list = { b: quote('bonk', 2) }
  const { reply } = await say(waiting, '/skips')
  expect(reply).toContain('price ran away: +96%, 1 of 1 higher')
  expect(reply).toContain('1 more without a price')
})
