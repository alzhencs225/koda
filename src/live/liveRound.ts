import {
  applyTargets,
  missedBuy,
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
import { tokenAccountOf } from './addresses'
import {
  fetchHeld,
  fetchMint,
  fetchQuotes,
  fetchSignatures,
  fetchTransaction,
  makerDangers,
  TOO_BUSY,
} from './services'
import type { CoinQuote } from './services'

/** Older buys are not copied, because the price has already moved on. */
export const MAX_BUY_AGE_MS = 2 * 60 * 1000
const MAX_NEW_TRANSACTIONS = 10
/** Solana can lose track of a transaction. After this long, koda moves on. */
const GIVE_UP_MS = 5 * 60 * 1000
/** Selling this much of a coin counts as being out of it. */
const NEARLY_ALL = 0.95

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
  /** Some wallets could not be read. Everything else in here is still good. */
  problem?: string
  /** The service is down or busy, so leave it alone for a while. */
  tired?: boolean
}

/** Limits that only count for real money. */
export interface RealLimits {
  mostUsd: number
}

/** When this many wallets in a row fail and none worked, koda stops asking. */
const MAX_FAILURES = 3

type SolPrice = () => Promise<number>

interface WalletNews {
  trades: SeenTrade[]
  cursor?: string
  unread?: boolean
}

/** Takes the coins you hold because of this wallet, to look for missed sales. */
async function readWallet(
  rpcUrl: string,
  wallet: string,
  cursor: string | undefined,
  mints: string[],
  solPrice: SolPrice,
): Promise<WalletNews> {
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
  let mayHaveMissed = found.length >= MAX_NEW_TRANSACTIONS
  for (const { signature, err, blockTime } of found.reverse()) {
    if (!err) {
      const transaction = await fetchTransaction(rpcUrl, signature)
      if (!transaction) {
        const isOld = blockTime && Date.now() - blockTime * 1000 > GIVE_UP_MS
        if (isOld) {
          mayHaveMissed = true
          reached = signature
          continue
        }
        // Not ready yet. Stop here and try this one again next round.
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
  if (mayHaveMissed) {
    trades.push(...(await findMissedSales(rpcUrl, wallet, mints, reached)))
  }
  return { trades, cursor: reached, unread }
}

/**
 * After a long pause, or with a very busy wallet, there is more news than koda
 * reads, and a sale can be in the part it skipped. So it looks at the wallet
 * itself: when a coin you copied is all gone there, that counts as a sale.
 */
async function findMissedSales(
  rpcUrl: string,
  wallet: string,
  mints: string[],
  signature: string,
): Promise<SeenTrade[]> {
  const sales: SeenTrade[] = []
  for (const mint of mints) {
    const facts = await fetchMint(rpcUrl, mint)
    if (!facts) continue
    const account = await tokenAccountOf(wallet, mint, facts.tokenProgram).catch(
      () => null,
    )
    if (!account || (await fetchHeld(rpcUrl, account)) > 0n) continue
    sales.push({
      side: 'sell',
      mint,
      tokenAmount: 0,
      paidUsd: null,
      share: 1,
      followId: wallet,
      signature,
      happenedAt: Date.now(),
    })
  }
  return sales
}

/** Only new prices, to see if a trade reached one of its targets. */
export async function gatherPrices(account: Account): Promise<LiveNews> {
  const mints = new Set(
    [...openPositions(account), ...ordersOf(account)].map((item) => item.coinId),
  )
  const quotes = mints.size > 0 ? await fetchQuotes([...mints]) : {}
  return { trades: [], cursors: {}, quotes }
}

const reasonOf = (error: unknown) =>
  error instanceof Error ? error.message : 'unknown error'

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

/**
 * Reads every copied wallet, then the prices of all coins that matter. Prices
 * come from another service than wallets. So when a wallet cannot be read, the
 * others still are, and your targets still work.
 */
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
  const problems: string[] = []
  let read = 0
  for (const { id } of wallets) {
    const copied = open.filter((item) => item.followId === id)
    const mints = [...new Set(copied.map((item) => item.coinId))]
    try {
      const { trades, cursor, unread } = await readWallet(
        rpcUrl,
        id,
        account.cursors[id],
        mints,
        solPrice,
      )
      // All or nothing, so the next round never counts a sale twice.
      news.trades.push(...trades)
      if (cursor) news.cursors[id] = cursor
      if (unread) news.unread = true
      read += 1
    } catch (error) {
      problems.push(reasonOf(error))
      // A service that is down makes every wallet wait, and your targets too.
      if (read === 0 && problems.length === MAX_FAILURES) break
    }
  }
  if (problems.length > 0) {
    news.problem =
      read === 0
        ? problems[0]
        : `${problems.length} of ${wallets.length} wallets: ${problems[0]}`
    news.tired = read === 0 || problems.includes(TOO_BUSY)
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

  for (const [index, trade] of news.trades.entries()) {
    const follow = followed(trade.followId)
    if (!follow) continue
    if (trade.side === 'sell') {
      const share = real ? 1 : trade.share
      next = traderSold(next, follow, trade.mint, now, trade.signature, share)
      continue
    }
    if (!follow.active || !isFresh(trade, new Date(now).getTime())) continue
    const id = `${trade.signature}-${trade.mint}`
    const quote = news.quotes[trade.mint]
    if (!quote) {
      const buy = { id, coinId: trade.mint, signature: trade.signature }
      next = missedBuy(next, follow, buy, now)
      continue
    }
    const soldAgain = news.trades
      .slice(index + 1)
      .some(
        (other) =>
          other.side === 'sell' &&
          other.followId === trade.followId &&
          other.mint === trade.mint &&
          (other.share ?? 1) >= NEARLY_ALL,
      )
    next = traderBought(
      next,
      real
        ? { ...follow, sizeUsd: Math.min(follow.sizeUsd, real.mostUsd) }
        : follow,
      {
        id,
        coinId: trade.mint,
        traderBuyUsd: trade.paidUsd ?? trade.tokenAmount * quote.priceUsd,
        traderPriceUsd:
          trade.paidUsd === null ? null : trade.paidUsd / trade.tokenAmount,
        dangers: news.dangers?.[trade.mint],
        signature: trade.signature,
        soldAgain,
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
