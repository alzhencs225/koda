import { afterEach, expect, it, vi } from 'vitest'
import { quoteBuy } from './realTrade'
import { SOL_MINT } from './readTrades'
import { fetchLamports, fetchQuotes, readMint, readText, TOKEN_PROGRAM } from './services'

afterEach(() => vi.unstubAllGlobals())
const answer = (body: unknown) =>
  vi.stubGlobal('fetch', async () => Response.json(body))

it('stops reading an answer that is far too long', async () => {
  let sent = 0
  const endless = new ReadableStream<Uint8Array>({
    pull(controller) {
      sent += 1
      controller.enqueue(new Uint8Array(100).fill(97))
    },
  })
  await expect(readText(new Response(endless), 1_000)).rejects.toThrow('too long')
  expect(sent).toBeLessThan(20)
  // Letters that are cut in two by the network still arrive whole.
  const [first, ...rest] = new TextEncoder().encode('é ok')
  const parts = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([first]))
      controller.enqueue(new Uint8Array(rest))
      controller.close()
    },
  })
  expect(await readText(new Response(parts))).toBe('é ok')
})

it('cleans and shortens what a service says went wrong', async () => {
  answer({ error: { message: `bad\u202e\n${'x'.repeat(500)}` } })
  const error = await fetchLamports('', 'wallet').catch((problem: Error) => problem)
  expect((error as Error).message).toMatch(/^bad x+$/)
  expect((error as Error).message).toHaveLength(120)
  for (const odd of [null, {}, { error: { message: 5 } }]) {
    answer(odd)
    await expect(fetchLamports('', 'wallet')).rejects.toThrow('empty')
  }
})

it('takes only a real balance', async () => {
  answer({ result: { value: 5_000 } })
  expect(await fetchLamports('', 'wallet')).toBe(5_000)
  for (const value of [undefined, null, '9', -1, 0.5]) {
    answer({ result: { value } })
    await expect(fetchLamports('', 'wallet')).rejects.toThrow('unclear')
  }
})

it('refuses a coin with impossible decimals', () => {
  const mint = (decimals: unknown) =>
    readMint({
      owner: TOKEN_PROGRAM,
      data: { parsed: { type: 'mint', info: { decimals: decimals as number } } },
    })
  expect(mint(6)?.decimals).toBe(6)
  for (const odd of ['6', -1, 1.5, 256, null]) expect(mint(odd)).toBeNull()
})

it('keeps the other prices when one dead coin cannot be checked', async () => {
  const DEAD = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
  const pair = (address: string, usd: number) => ({
    baseToken: { address, symbol: 'x' },
    priceUsd: '3',
    liquidity: { usd },
  })
  vi.stubGlobal('fetch', async (address: string) =>
    address.includes('token-pairs')
      ? new Response('', { status: 429 })
      : Response.json([pair(SOL_MINT, 9e6), pair(DEAD, 1)]),
  )
  const quotes = await fetchQuotes([SOL_MINT, DEAD])
  expect(Object.keys(quotes)).toEqual([SOL_MINT])
  // A real trade waits, because it needs every price.
  await expect(fetchQuotes([SOL_MINT, DEAD], true)).rejects.toThrow('too many')
})

/** Two services that each say what one sol costs. */
function market(dexscreener: string, jupiter: number) {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (address: string) => {
    if (address.includes('dexscreener')) {
      return Response.json([
        {
          baseToken: { address: SOL_MINT, symbol: 'SOL' },
          priceUsd: dexscreener,
          liquidity: { usd: 9e6 },
        },
      ])
    }
    const amount = new URL(address).searchParams.get('amount')!
    asked.push(amount)
    return Response.json({
      outAmount: String(jupiter * 1e6),
      otherAmountThreshold: '1',
    })
  })
  return asked
}

it('buys only when two services agree on the price of sol', async () => {
  const asked = market('100', 102)
  await quoteBuy('coin', 5)
  // The higher price counts, so it never spends more than you said.
  expect(asked.at(-1)).toBe(String(Math.round((5 / 102) * 1e9)))

  // At $1 for a sol, your $5 would have been 5 sol.
  const wrong = market('1', 102)
  await expect(quoteBuy('coin', 5)).rejects.toThrow('do not agree')
  expect(wrong).toEqual([String(1e9)])
})
