import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { peekWallet } from './peekWallet'

// Reading a wallet's past while the free connection drops some answers.

const WALLET = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'
const COIN = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const SOL = 'So11111111111111111111111111111111111111112'
const TIME = 1_798_000_000

/** They pay 1 SOL for 10 coins. */
const buy = {
  blockTime: TIME,
  meta: {
    err: null,
    preBalances: [2e9],
    postBalances: [1e9],
    preTokenBalances: [],
    postTokenBalances: [
      { mint: COIN, owner: WALLET, uiTokenAmount: { uiAmountString: '10' } },
    ],
  },
  transaction: { message: { accountKeys: [{ pubkey: WALLET }] } },
}

/** Says how often a transaction was already asked for, starting at 1. */
type Answer = (signature: string, time: number) => unknown

function world(
  count: number,
  answer: Answer,
  blockTime: number | null = TIME,
  liquidityUsd = 90_000,
) {
  const times = new Map<string, number>()
  vi.stubGlobal('fetch', async (address: string, options?: RequestInit) => {
    if (address.includes('dexscreener')) {
      return Response.json(
        [SOL, COIN].map((id) => ({
          baseToken: { address: id, symbol: 'test' },
          priceUsd: '100',
          liquidity: { usd: id === COIN ? liquidityUsd : 90_000 },
        })),
      )
    }
    const { method, params } = JSON.parse(String(options?.body))
    if (method === 'getSignaturesForAddress') {
      const result = Array.from({ length: count }, (_, i) => ({
        signature: `s${i}`,
        err: null,
        blockTime,
      }))
      return Response.json({ result })
    }
    const time = (times.get(params[0]) ?? 0) + 1
    times.set(params[0], time)
    const result = answer(params[0], time)
    return result === 'busy'
      ? new Response('', { status: 429 })
      : Response.json({ result })
  })
}

async function peek() {
  const found = peekWallet('', WALLET)
  found.catch(() => {})
  await vi.advanceTimersByTimeAsync(60_000)
  return found
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('asks a second time before it gives up on a transaction', async () => {
  world(20, (_, time) => (time === 1 ? 'busy' : buy))
  const { trades, unread } = await peek()
  expect(trades).toHaveLength(20)
  expect(unread).toBe(0)
})

it('leaves out one it cannot read, and says so', async () => {
  world(20, (signature) => (signature === 's3' ? 'busy' : buy))
  const { trades, unread, checked } = await peek()
  expect([trades.length, unread, checked]).toEqual([19, 1, 20])
})

it('gives no report when too much is missing', async () => {
  world(20, (signature) => (signature.length === 2 ? 'busy' : buy))
  await expect(peek()).rejects.toThrow('too much of their history')
})

it('gives no price to a coin nobody can sell any more', async () => {
  world(1, () => buy)
  expect((await peek()).prices[COIN]).toBe(100)
  world(1, () => buy, TIME, 3)
  const { prices, trades } = await peek()
  expect(prices[COIN]).toBeUndefined()
  expect(trades[0].symbol).toBe('test')
})

it('never puts a trade in 1970', async () => {
  world(1, () => buy, null)
  const [trade] = (await peek()).trades
  expect(trade.at).toBe(new Date(TIME * 1000).toISOString())
  world(1, () => ({ ...buy, blockTime: null }), null)
  expect(await peek()).toMatchObject({ trades: [], unread: 1 })
})
