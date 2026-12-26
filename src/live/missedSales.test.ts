import { afterEach, expect, it, vi } from 'vitest'
import { createAccount, openPositions, saveFollow } from '../engine/account'
import type { Follow, Position } from '../types/koda'
import { applyNews, gatherNews } from './liveRound'
import { TOKEN_PROGRAM } from './services'

const TRADER = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'
const COIN = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

const follow: Follow = {
  id: TRADER,
  name: 'test',
  active: true,
  sizeMode: 'fixed',
  sizeUsd: 50,
  sizePct: 5,
  exitMode: 'mirror',
  takeProfitPct: 0,
  stopLossPct: 0,
}

/** You hold a coin you copied, and koda read up to "start". */
function holding() {
  const account = saveFollow(createAccount(), follow)
  const now = new Date().toISOString()
  const quote = {
    symbol: 'test',
    priceUsd: 2,
    liquidityUsd: 90_000,
    marketCapUsd: 900_000,
  }
  return applyNews(
    account,
    {
      trades: [
        {
          side: 'buy',
          mint: COIN,
          tokenAmount: 100,
          paidUsd: 200,
          followId: TRADER,
          signature: 'start',
          happenedAt: Date.now(),
        },
      ],
      cursors: { [TRADER]: 'start' },
      quotes: { [COIN]: quote },
    },
    now,
  )
}

/** A Solana where the trader made some failed transactions and has some coins. */
function solana(transactions: number, left: string | null) {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (address: string, options?: RequestInit) => {
    if (address.includes('dexscreener')) {
      return Response.json([
        {
          baseToken: { address: COIN, symbol: 'test' },
          priceUsd: '2',
          liquidity: { usd: 90_000 },
        },
      ])
    }
    const { method, params } = JSON.parse(String(options?.body))
    asked.push(method)
    if (method === 'getSignaturesForAddress') {
      const result = Array.from({ length: transactions }, (_, i) => ({
        signature: `tx${transactions - i}`,
        err: 'failed',
      }))
      return Response.json({ result })
    }
    const parsed =
      params[0] === COIN
        ? { type: 'mint', info: { decimals: 5 } }
        : { info: { tokenAmount: { amount: left } } }
    const value =
      params[0] !== COIN && left === null
        ? null
        : { owner: TOKEN_PROGRAM, data: { parsed } }
    return Response.json({ result: { value } })
  })
  return asked
}

afterEach(() => vi.unstubAllGlobals())

it('sells when the trader sold in the part koda could not read', async () => {
  const account = holding()
  expect(openPositions(account)).toHaveLength(1)
  for (const left of [null, '0']) {
    solana(10, left)
    const news = await gatherNews(account, '')
    expect(news.trades).toMatchObject([{ side: 'sell', mint: COIN, share: 1 }])
    const next = applyNews(account, news, new Date().toISOString())
    expect(openPositions(next)).toEqual([] as Position[])
    expect(next.cursors[TRADER]).toBe('tx10')
  }
})

it('keeps the coin while the trader still has some', async () => {
  solana(10, '7')
  expect((await gatherNews(holding(), '')).trades).toEqual([])
})

it('asks for nothing extra when it read everything', async () => {
  const asked = solana(9, null)
  expect((await gatherNews(holding(), '')).trades).toEqual([])
  expect(asked).toEqual(['getSignaturesForAddress'])
})
