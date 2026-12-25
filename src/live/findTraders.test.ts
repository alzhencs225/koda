import { expect, it } from 'vitest'
import { pickCandidates } from './findTraders'
import type { PoolTrade } from './scan'

const trade = (wallet: string, side: PoolTrade['side'], usd: number) => ({
  wallet,
  side,
  usd,
})

it('finds who took out more than they put in, on the most coins', () => {
  const winner = [trade('one', 'buy', 100), trade('one', 'sell', 300)]
  const found = pickCandidates([
    {
      symbol: 'a',
      trades: [
        ...winner,
        trade('two', 'buy', 50),
        trade('two', 'sell', 70),
        trade('lost', 'buy', 100),
        trade('lost', 'sell', 20),
        trade('only-sold', 'sell', 900),
        ...Array.from({ length: 9 }, () => [
          trade('bot', 'buy', 100),
          trade('bot', 'sell', 101),
        ]).flat(),
      ],
    },
    {
      symbol: 'b',
      trades: [trade('two', 'buy', 50), trade('two', 'sell', 60)],
    },
  ])
  expect(found.map((item) => item.wallet)).toEqual(['two', 'one'])
  expect(found[0]).toEqual({
    wallet: 'two',
    coins: ['a', 'b'],
    spentUsd: 100,
    returnedUsd: 130,
  })
})
