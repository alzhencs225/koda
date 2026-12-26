import { describe, expect, it, vi } from 'vitest'
import { createAccount, openPositions, saveFollow } from '../engine/account'
import type { Follow } from '../types/koda'
import { applyNews, MAX_BUY_AGE_MS } from './liveRound'
import type { LiveNews, SeenTrade } from './liveRound'
import { readTrades, SOL_MINT } from './readTrades'
import type { SolanaTransaction } from './readTrades'
import { fetchQuotes, readQuotes } from './services'

const WALLET = 'TestWaLLet1111111111111111111111111111111111'
const COIN = 'TestCoin111111111111111111111111111111111111'
const OTHER = 'OtherCoin11111111111111111111111111111111111'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

type Amounts = Record<string, number>

function transaction(
  sol: [number, number],
  before: Amounts,
  after: Amounts,
): SolanaTransaction {
  const balances = (amounts: Amounts) =>
    Object.entries(amounts).map(([mint, amount]) => ({
      mint,
      owner: WALLET,
      uiTokenAmount: { uiAmountString: String(amount) },
    }))
  return {
    meta: {
      err: null,
      preBalances: [sol[0] * 1e9],
      postBalances: [sol[1] * 1e9],
      preTokenBalances: balances(before),
      postTokenBalances: balances(after),
    },
    transaction: { message: { accountKeys: [{ pubkey: WALLET }] } },
  }
}

const read = (tx: SolanaTransaction) => readTrades(tx, WALLET, 100)

describe('reading trades', () => {
  it('sees a buy paid with sol', () => {
    const [trade] = read(transaction([5, 3], {}, { [COIN]: 1_000 }))
    expect(trade).toMatchObject({ side: 'buy', mint: COIN, tokenAmount: 1_000 })
    expect(trade.paidUsd).toBeCloseTo(200)
  })

  it('sees a sale paid in dollars', () => {
    const tx = transaction(
      [1, 0.99999],
      { [COIN]: 500, [USDC]: 10 },
      { [COIN]: 0, [USDC]: 85 },
    )
    const [trade] = read(tx)
    expect(trade).toMatchObject({ side: 'sell', mint: COIN })
    expect(trade.paidUsd).toBeCloseTo(75, 1)
  })

  it('counts wrapped sol as money', () => {
    const tx = transaction([1, 1], { [SOL_MINT]: 2 }, { [COIN]: 9 })
    expect(read(tx)).toMatchObject([{ side: 'buy', paidUsd: 200 }])
  })

  it('reads a coin for coin swap as a sale and a buy', () => {
    const trades = read(transaction([1, 1], { [COIN]: 5 }, { [OTHER]: 7 }))
    expect(trades.map((t) => [t.side, t.paidUsd]).sort()).toEqual([
      ['buy', null],
      ['sell', null],
    ])
  })

  it('ignores gifts, transfers and failed transactions', () => {
    expect(read(transaction([1, 0.998], {}, { [COIN]: 5 }))).toEqual([])
    expect(read(transaction([1, 0.998], { [COIN]: 5 }, {}))).toEqual([])
    const failed = transaction([5, 3], {}, { [COIN]: 5 })
    failed.meta!.err = { InstructionError: [] }
    expect(read(failed)).toEqual([])
  })
})

it('uses the deepest market for a price', () => {
  const pair = (priceUsd: string, usd?: number) => ({
    baseToken: { address: COIN, symbol: 'TEST' },
    priceUsd,
    ...(usd !== undefined && { liquidity: { usd } }),
  })
  const quotes = readQuotes([pair('1', 10), pair('2', 900), pair('3')])
  expect(quotes[COIN].priceUsd).toBe(2)
  expect(readQuotes([pair('1')])[COIN].liquidityUsd).toBeNull()
})

describe('applying live news', () => {
  const NOW = '2026-01-02T12:00:00.000Z'
  const nowMs = new Date(NOW).getTime()
  const follow: Follow = {
    id: WALLET,
    name: 'test',
    active: true,
    sizeMode: 'fixed',
    sizeUsd: 50,
    sizePct: 5,
    exitMode: 'mirror',
    takeProfitPct: 0,
    stopLossPct: 0,
  }
  const quote = {
    symbol: 'TEST',
    priceUsd: 2,
    liquidityUsd: 90_000,
    marketCapUsd: 900_000,
  }

  function news(trade: Partial<SeenTrade>, priceUsd = 2): LiveNews {
    return {
      trades: [
        {
          side: 'buy',
          mint: COIN,
          tokenAmount: 100,
          paidUsd: 200,
          followId: WALLET,
          signature: 'sig1',
          happenedAt: nowMs - 5_000,
          ...trade,
        },
      ],
      cursors: { [WALLET]: 'sig1' },
      quotes: { [COIN]: { ...quote, priceUsd } },
    }
  }
  const account = saveFollow(createAccount(), follow)

  it('copies a fresh buy once, then sells when they sell', () => {
    const bought = applyNews(account, news({}), NOW)
    expect(bought.cashUsd).toBe(950)
    expect(bought.cursors[WALLET]).toBe('sig1')
    expect(applyNews(bought, news({}), NOW).cashUsd).toBe(950)

    const sold = applyNews(bought, news({ side: 'sell' }, 4), NOW)
    expect(openPositions(sold)).toEqual([])
    expect(sold.cashUsd).toBeCloseTo(950 + 50 * 2 * (0.99 / 1.01), 0)
    expect(sold.coins).toEqual({})
  })

  it('never plans more than the limit per trade in live mode', () => {
    const poor = { ...account, cashUsd: 12 }
    expect(applyNews(poor, news({}), NOW, { mostUsd: 5 }).positions[0].sizeUsd).toBe(5)
  })

  it('skips a buy once the price has run away', () => {
    const late = applyNews(account, news({ paidUsd: 100 }), NOW)
    expect(late.activity[0].reasons[0].topic).toBe('price ran away')
  })

  it('leaves old buys alone', () => {
    const old = news({ happenedAt: nowMs - MAX_BUY_AGE_MS - 1 })
    expect(applyNews(account, old, NOW).activity).toEqual([])
  })

  it('says so once when a new coin has no price yet', () => {
    const early = { ...news({}), quotes: {} }
    const next = applyNews(applyNews(account, early, NOW), early, NOW)
    expect(next.cashUsd).toBe(account.cashUsd)
    expect(next.activity).toHaveLength(1)
    expect(next.activity[0]).toMatchObject({
      outcome: 'skipped',
      coinId: COIN,
      reasons: [{ topic: 'no price yet' }],
    })
    // Older buys and paused traders stay quiet, with or without a price.
    const paused = saveFollow(account, { ...follow, active: false })
    expect(applyNews(paused, early, NOW).activity).toEqual([])
  })

  it('drops news about someone you stopped copying', () => {
    const next = applyNews(createAccount(), news({}), NOW)
    expect(next.activity).toEqual([])
    expect(next.cursors).toEqual({})
  })
})

describe('prices', () => {
  it('checks every pool when the first answer is an abandoned one', async () => {
    const pool = (priceUsd: string, usd?: number) => ({
      baseToken: { address: COIN, symbol: 'Test' },
      priceUsd,
      liquidity: usd === undefined ? undefined : { usd },
    })
    const answer = vi.fn(async (url: string) =>
      Response.json(
        url.includes('token-pairs')
          ? [pool('0.0000001'), pool('0.002', 20_000)]
          : [pool('0.0000001')],
      ),
    )
    vi.stubGlobal('fetch', answer)
    const quotes = await fetchQuotes([COIN])
    vi.unstubAllGlobals()
    expect(quotes[COIN]).toMatchObject({ priceUsd: 0.002, liquidityUsd: 20_000 })
    expect(answer).toHaveBeenCalledTimes(2)
  })
})
