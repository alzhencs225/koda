import {
  applyTargets,
  openPositions,
  recordValue,
  traderBought,
  traderSold,
  withPrice,
} from '../engine/account'
import { fillOrders, ordersOf } from '../engine/orders'
import type { Account } from '../types/koda'
import { readTrades, SOL_MINT } from './readTrades'
import type { WalletTrade } from './readTrades'
import {
  fetchMint,
  fetchQuotes,
  fetchSignatures,
  fetchTransaction,
  makerDangers,
} from './services'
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
  /** What the makers of new coins can still do. Null when unknown. */
  dangers?: Record<string, string[] | null>
  /** A new transaction could not be read yet. Try again soon. */
  unread?: boolean
}

/** Limits that only count for real money. */
export interface RealLimits {
  mostUsd: number
}

type SolPrice = () => Promise<number>

async function readWallet(
  rpcUrl: string,
  wallet: string,
  cursor: string | undefined,
  solPrice: SolPrice,
): Promise<{ trades: SeenTrade[]; cursor?: string; unread?: boolean }> {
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
  let unread = false
  for (const { signature, err, blockTime } of found.reverse()) {
    if (!err) {
      const transaction = await fetchTransaction(rpcUrl, signature)
      // Not ready yet. Stop here and try this one again next round.
      if (!transaction) {
        unread = true
        break
      }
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
  return { trades, cursor: reached, unread }
}

/** Only new prices, to see if a trade reached one of its targets. */
export async function gatherPrices(account: Account): Promise<LiveNews> {
  const mints = new Set(
    [...openPositions(account), ...ordersOf(account)].map((item) => item.coinId),
  )
  const quotes = mints.size > 0 ? await fetchQuotes([...mints]) : {}
  return { trades: [], cursors: {}, quotes }
}

const isFresh = (trade: SeenTrade, nowMs: number) =>
  nowMs - trade.happenedAt <= MAX_BUY_AGE_MS

/** Asks Solana about each coin that may be bought this round. */
async function checkMakers(rpcUrl: string, trades: SeenTrade[]) {
  const buys = trades.filter(
    (trade) => trade.side === 'buy' && isFresh(trade, Date.now()),
  )
  const mints = [...new Set(buys.map((trade) => trade.mint))]
  const answers = await Promise.all(
    mints.map(async (mint) => {
      const facts = await fetchMint(rpcUrl, mint).catch(() => null)
      return [mint, facts && makerDangers(facts)] as const
    }),
  )
  return Object.fromEntries(answers)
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
    if (result.unread) news.unread = true
  }

  const mints = new Set([
    ...open.map((item) => item.coinId),
    ...ordersOf(account).map((order) => order.coinId),
    ...news.trades.map((trade) => trade.mint),
  ])
  if (mints.size > 0) news.quotes = await fetchQuotes([...mints])
  if (account.rules.skipUnsafe) {
    news.dangers = await checkMakers(rpcUrl, news.trades)
  }
  return news
}

/**
 * Applies a round. The account may have changed while it was loading. In live
 * mode a copy never costs more than your limit per trade, and a sale always
 * sells everything.
 */
export function applyNews(
  account: Account,
  news: LiveNews,
  now: string,
  real?: RealLimits,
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
      const share = real ? 1 : trade.share
      next = traderSold(next, follow, trade.mint, now, trade.signature, share)
      continue
    }
    const quote = news.quotes[trade.mint]
    if (!quote || !follow.active) continue
    if (!isFresh(trade, new Date(now).getTime())) continue
    next = traderBought(
      next,
      real
        ? { ...follow, sizeUsd: Math.min(follow.sizeUsd, real.mostUsd) }
        : follow,
      {
        id: `${trade.signature}-${trade.mint}`,
        coinId: trade.mint,
        traderBuyUsd: trade.paidUsd ?? trade.tokenAmount * quote.priceUsd,
        traderPriceUsd:
          trade.paidUsd === null ? null : trade.paidUsd / trade.tokenAmount,
        dangers: news.dangers?.[trade.mint],
        signature: trade.signature,
      },
      now,
    )
  }

  // A real buy needs your approval, so there are no orders in live mode.
  if (!real) next = fillOrders(next, now)
  next = recordValue(applyTargets(next, now, Boolean(real)), now)

  // Only remember coins you hold or wait for, so saved data stays small.
  const held = new Set(
    [...openPositions(next), ...ordersOf(next)].map((item) => item.coinId),
  )
  return {
    ...next,
    coins: Object.fromEntries(
      Object.entries(next.coins).filter(([mint]) => held.has(mint)),
    ),
  }
}
