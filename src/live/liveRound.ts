import {
  applyTargets,
  openPositions,
  recordValue,
  traderBought,
  traderSold,
  withPrice,
} from '../engine/account'
import type { Account } from '../types/koda'
import { readTrades, SOL_MINT } from './readTrades'
import type { WalletTrade } from './readTrades'
import { fetchQuotes, fetchSignatures, fetchTransaction } from './services'
import type { CoinQuote } from './services'

/** Older buys are not copied, because the price has already moved on. */
export const MAX_BUY_AGE_MS = 2 * 60 * 1000
const MAX_NEW_TRANSACTIONS = 10

export interface SeenTrade extends WalletTrade {
  followId: string
  signature: string
  happenedAt: number
}

/** Everything one round learned, ready to be applied to the account. */
export interface LiveNews {
  trades: SeenTrade[]
  cursors: Record<string, string>
  quotes: Record<string, CoinQuote>
}

type SolPrice = () => Promise<number>

async function readWallet(
  rpcUrl: string,
  wallet: string,
  cursor: string | undefined,
  solPrice: SolPrice,
): Promise<{ trades: SeenTrade[]; cursor?: string }> {
  // The first look only marks where to start. Old trades are not copied.
  if (!cursor) {
    const [latest] = await fetchSignatures(rpcUrl, wallet, 1)
    return { trades: [], cursor: latest?.signature }
  }

  const found = await fetchSignatures(
    rpcUrl,
    wallet,
    MAX_NEW_TRANSACTIONS,
    cursor,
  )
  const trades: SeenTrade[] = []
  let reached = cursor
  for (const { signature, err, blockTime } of found.reverse()) {
    if (!err) {
      const transaction = await fetchTransaction(rpcUrl, signature)
      // Not ready yet. Stop here and try this one again next round.
      if (!transaction) break
      const seen = readTrades(transaction, wallet, await solPrice())
      for (const trade of seen) {
        trades.push({
          ...trade,
          followId: wallet,
          signature,
          happenedAt: (blockTime ?? Date.now() / 1000) * 1000,
        })
      }
    }
    reached = signature
  }
  return { trades, cursor: reached }
}

/** Reads every copied wallet, then the prices of all coins that matter. */
export async function gatherNews(
  account: Account,
  rpcUrl: string,
): Promise<LiveNews> {
  const open = openPositions(account)
  // A paused trader is still read while you hold something they bought.
  const wallets = account.follows.filter(
    (follow) =>
      follow.active || open.some((item) => item.followId === follow.id),
  )

  let solPriceUsd: number | undefined
  const solPrice: SolPrice = async () => {
    solPriceUsd ??= (await fetchQuotes([SOL_MINT]))[SOL_MINT]?.priceUsd
    if (solPriceUsd === undefined) throw new Error('no price for SOL')
    return solPriceUsd
  }

  const news: LiveNews = { trades: [], cursors: {}, quotes: {} }
  // One at a time, to be gentle on the free public connection.
  for (const { id } of wallets) {
    const result = await readWallet(rpcUrl, id, account.cursors[id], solPrice)
    news.trades.push(...result.trades)
    if (result.cursor) news.cursors[id] = result.cursor
  }

  const mints = new Set([
    ...open.map((item) => item.coinId),
    ...news.trades.map((trade) => trade.mint),
  ])
  if (mints.size > 0) news.quotes = await fetchQuotes([...mints])
  return news
}

/** Applies a round. The account may have changed while it was loading. */
export function applyNews(
  account: Account,
  news: LiveNews,
  now: string,
): Account {
  const coins = { ...account.coins }
  for (const [mint, quote] of Object.entries(news.quotes)) {
    coins[mint] = withPrice(coins[mint], quote)
  }
  const followed = (id: string) =>
    account.follows.find((follow) => follow.id === id)

  let next: Account = {
    ...account,
    coins,
    cursors: {
      ...account.cursors,
      ...Object.fromEntries(
        Object.entries(news.cursors).filter(([id]) => followed(id)),
      ),
    },
  }

  for (const trade of news.trades) {
    const follow = followed(trade.followId)
    if (!follow) continue
    if (trade.side === 'sell') {
      next = traderSold(next, follow, trade.mint, now, trade.signature)
      continue
    }
    const quote = news.quotes[trade.mint]
    const age = new Date(now).getTime() - trade.happenedAt
    if (!quote || !follow.active || age > MAX_BUY_AGE_MS) continue
    next = traderBought(
      next,
      follow,
      {
        id: `${trade.signature}-${trade.mint}`,
        coinId: trade.mint,
        traderBuyUsd: trade.paidUsd ?? trade.tokenAmount * quote.priceUsd,
        traderPriceUsd:
          trade.paidUsd === null ? null : trade.paidUsd / trade.tokenAmount,
        signature: trade.signature,
      },
      now,
    )
  }

  next = recordValue(applyTargets(next, now), now)

  // Only remember coins you hold, so saved data stays small.
  const held = new Set(openPositions(next).map((item) => item.coinId))
  return {
    ...next,
    coins: Object.fromEntries(
      Object.entries(next.coins).filter(([mint]) => held.has(mint)),
    ),
  }
}
