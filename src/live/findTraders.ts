import { fetchTrades, scanCoins } from './scan'
import type { PoolTrade } from './scan'

// Finds wallets worth a closer look: they trade the coins that are rising
// today, and took more money out than they put in. It is a start, not a
// ranking. The report of a wallet says how well it really did.

/** The free service allows few requests, so only the top ones. */
const COINS = 5
const MIN_SPENT_USD = 40
/** More trades than this in one short list is nearly always a bot. */
const MAX_TRADES_PER_COIN = 12

export interface Candidate {
  wallet: string
  /** Coins they traded, by name. */
  coins: string[]
  spentUsd: number
  returnedUsd: number
}

/** Adds up what each wallet did. Only coins they both bought and sold count. */
export function pickCandidates(
  lists: { symbol: string; trades: PoolTrade[] }[],
): Candidate[] {
  const found = new Map<string, Candidate>()
  const bots = new Set<string>()
  for (const { symbol, trades } of lists) {
    const wallets = new Map<string, PoolTrade[]>()
    for (const trade of trades) {
      wallets.set(trade.wallet, [...(wallets.get(trade.wallet) ?? []), trade])
    }
    for (const [wallet, own] of wallets) {
      if (own.length > MAX_TRADES_PER_COIN) bots.add(wallet)
      const total = (side: PoolTrade['side']) =>
        own
          .filter((trade) => trade.side === side)
          .reduce((sum, trade) => sum + trade.usd, 0)
      const spent = total('buy')
      const returned = total('sell')
      if (spent < MIN_SPENT_USD || returned === 0) continue
      const known = found.get(wallet)
      found.set(wallet, {
        wallet,
        coins: [...(known?.coins ?? []), symbol],
        spentUsd: (known?.spentUsd ?? 0) + spent,
        returnedUsd: (known?.returnedUsd ?? 0) + returned,
      })
    }
  }
  return [...found.values()]
    .filter(
      (item) => !bots.has(item.wallet) && item.returnedUsd > item.spentUsd,
    )
    .sort(
      (a, b) =>
        b.coins.length - a.coins.length ||
        b.returnedUsd - b.spentUsd - (a.returnedUsd - a.spentUsd),
    )
}

export async function findTraders(): Promise<Candidate[]> {
  const coins = (await scanCoins('gainers')).slice(0, COINS)
  const answers = await Promise.allSettled(
    coins.map(async ({ pool, quote }) => ({
      symbol: quote.symbol,
      trades: await fetchTrades(pool),
    })),
  )
  const lists = answers.flatMap((answer) =>
    answer.status === 'fulfilled' ? [answer.value] : [],
  )
  // One busy coin is fine. Nothing at all is a failure.
  if (lists.length === 0) throw new Error('the scanner is busy')
  return pickCandidates(lists)
}
