import { afterEach, expect, it, vi } from 'vitest'
import { createAccount, openPositions, saveFollow } from '../engine/account'
import type { Account, Follow } from '../types/koda'
import { applyNews, gatherNews } from './liveRound'

// What happens when only a part of the outside world works.

const GOOD = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'
const BAD = '7YttLkHDoNj9wyDur5pM1ejNaAvT9X4eqaYcHQqtj2G5'
const COIN = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

const follow = (id: string): Follow => ({
  id,
  name: id.slice(0, 4),
  active: true,
  sizeMode: 'fixed',
  sizeUsd: 50,
  sizePct: 5,
  exitMode: 'mirror',
  takeProfitPct: 0,
  stopLossPct: 30,
})

/** You hold a coin bought at $2, with a stop at -30%. */
function holding(ids: string[]): Account {
  const account = ids.reduce(
    (current, id) => saveFollow(current, follow(id)),
    createAccount(),
  )
  return {
    ...account,
    cursors: Object.fromEntries(ids.map((id) => [id, 'start'])),
    positions: [
      {
        id: 'p',
        followId: ids[0],
        traderName: 'them',
        coinId: COIN,
        symbol: 'test',
        openedAt: new Date().toISOString(),
        sizeUsd: 50,
        entryPriceUsd: 2,
      },
    ],
  }
}

type Answer = (method: string, params: unknown[]) => unknown

function world(solana: Answer) {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (address: string, options?: RequestInit) => {
    if (address.includes('dexscreener')) {
      return Response.json([
        {
          baseToken: { address: COIN, symbol: 'test' },
          priceUsd: '1',
          liquidity: { usd: 90_000 },
        },
      ])
    }
    const { method, params } = JSON.parse(String(options?.body))
    asked.push(`${method} ${params[0]}`)
    const result = solana(method, params)
    if (result === 'down') return new Response('', { status: 503 })
    if (result === 'busy') return new Response('', { status: 429 })
    return Response.json({ result })
  })
  return asked
}

afterEach(() => vi.unstubAllGlobals())
const now = () => new Date().toISOString()

it('still sells at your stop while solana does not answer', async () => {
  world(() => 'down')
  const account = holding([GOOD])
  const news = await gatherNews(account, '')
  expect(news).toMatchObject({ tired: true, problem: 'the service answered 503' })
  const next = applyNews(account, news, now())
  expect(openPositions(next)).toEqual([])
  expect(next.activity[0].reasons[0].text).toContain('stop loss')
  expect(next.cursors).toEqual(account.cursors)
})

it('reads the others when one wallet fails', async () => {
  world((_, [wallet]) =>
    wallet === BAD ? 'down' : [{ signature: 'new', err: 'failed' }],
  )
  const news = await gatherNews(holding([BAD, GOOD]), '')
  expect(news.cursors).toEqual({ [GOOD]: 'new' })
  expect(news.problem).toMatch(/^1 of 2 wallets/)
  expect(news.tired).toBe(false)
})

it('takes a rest when the service is too busy', async () => {
  world((_, [wallet]) => (wallet === BAD ? 'busy' : []))
  expect((await gatherNews(holding([GOOD, BAD]), '')).tired).toBe(true)
})

it('stops asking after three failures in a row', async () => {
  const ids = [GOOD, BAD, COIN, `${GOOD.slice(0, -1)}m`, `${GOOD.slice(0, -1)}k`]
  const asked = world(() => 'down')
  await gatherNews(holding(ids), '')
  expect(asked).toHaveLength(3)
})

it('waits for a new transaction, but not forever for an old one', async () => {
  const seconds = Math.floor(Date.now() / 1000)
  for (const [age, cursor] of [
    [10, 'start'],
    [600, 'lost'],
  ] as const) {
    world((method, [first]) => {
      if (method === 'getSignaturesForAddress') {
        return [{ signature: 'lost', err: null, blockTime: seconds - age }]
      }
      if (method === 'getTransaction') return null
      // Is the coin still there? This is not a coin, so there is no answer.
      return first === COIN ? { value: null } : null
    })
    const news = await gatherNews(holding([GOOD]), '')
    expect(news.cursors[GOOD]).toBe(cursor)
    expect(Boolean(news.unread)).toBe(age === 10)
  }
})
