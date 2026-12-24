import { expect, it } from 'vitest'
import type { WalletTrade } from './readTrades'
import { usualBuyUsd } from './peekWallet'

const trade = (side: 'buy' | 'sell', paidUsd: number | null): WalletTrade => ({
  side,
  mint: 'coin',
  tokenAmount: 1,
  paidUsd,
})

it('finds the usual buy, without sales, swaps or one huge buy', () => {
  expect(usualBuyUsd([])).toBeNull()
  expect(usualBuyUsd([trade('sell', 90), trade('buy', null)])).toBeNull()
  expect(
    usualBuyUsd([
      trade('buy', 10),
      trade('buy', 9_000),
      trade('buy', 30),
      trade('sell', 5_000),
    ]),
  ).toBe(30)
  expect(usualBuyUsd([trade('buy', 10), trade('buy', 30)])).toBe(20)
})
