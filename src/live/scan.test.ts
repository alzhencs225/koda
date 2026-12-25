import { expect, it } from 'vitest'
import { pickGainers, readBuyers, readCandles, readScan } from './scan'

const pool = (address: string, token: string, price: string | null) => ({
  attributes: {
    address,
    base_token_price_usd: price,
    market_cap_usd: null,
    fdv_usd: '88000.5',
    reserve_in_usd: '19192.1',
    price_change_percentage: { h1: '18.006', h24: null },
    volume_usd: { h24: '307047.5' },
    transactions: { h1: { buys: 60, sells: 33 } },
  },
  relationships: { base_token: { data: { id: token } } },
})

it('reads scanned coins, once each and only with a price', () => {
  const coins = readScan({
    data: [
      pool('pool1', 'solana_a', '0.00009'),
      pool('pool2', 'solana_a', '0.00008'),
      pool('pool3', 'solana_b', null),
      pool('pool4', 'solana_missing', '1'),
    ],
    included: [
      { id: 'solana_a', attributes: { address: 'mintA', name: 'A', symbol: 'AAA' } },
      { id: 'solana_b', attributes: { address: 'mintB' } },
    ],
  })
  expect(coins).toHaveLength(1)
  expect(coins[0]).toMatchObject({
    id: 'mintA',
    pool: 'pool1',
    quote: { symbol: 'aaa', priceUsd: 0.00009, marketCapUsd: 88000.5 },
    change1h: 18.006,
    change24h: null,
    buys1h: 60,
  })
  expect(readScan({})).toEqual([])
})

it('puts candles in order and drops broken ones', () => {
  const candles = readCandles({
    data: {
      attributes: { ohlcv_list: [[200, 2, 3, 1, 2, 50], [100, 1, 2, 1, 2, 9], [300, 1]] },
    },
  })
  expect(candles.map((candle) => candle.at)).toEqual([100, 200])
})

it('adds up what each wallet spent and leaves sells out', () => {
  const trade = (kind: string, wallet: string, usd: string) => ({
    attributes: { kind, tx_from_address: wallet, volume_in_usd: usd },
  })
  const buyers = readBuyers({
    data: [
      trade('buy', 'one', '40'),
      trade('sell', 'two', '900'),
      trade('buy', 'three', '50'),
      trade('buy', 'one', '30'),
    ],
  })
  expect(buyers.map((b) => [b.wallet, b.spentUsd, b.buys])).toEqual([
    ['one', 70, 2],
    ['three', 50, 1],
  ])
})

it('ranks gainers and leaves out coins you could not sell', () => {
  const coin = (id: string, change24h: number, more = {}) => ({
    id,
    pool: id,
    name: id,
    quote: { symbol: id, priceUsd: 1, liquidityUsd: 50_000, marketCapUsd: 1 },
    change1h: 0,
    change24h,
    volume24hUsd: 100_000,
    buys1h: 5,
    sells1h: 5,
    launchedAt: null,
    ...more,
  })
  const picked = pickGainers([
    coin('small', 20),
    coin('big', 300),
    coin('big', 300),
    coin('falling', -5),
    coin('trap', 900, { sells1h: 0 }),
    coin('quiet', 800, { volume24hUsd: 10 }),
  ])
  expect(picked.map((item) => item.id)).toEqual(['big', 'small'])
})
