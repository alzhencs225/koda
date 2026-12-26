import { isDead } from '../engine/account'
import { makeReport } from '../engine/report'
import type { PastTrade as ReportTrade, Report } from '../engine/report'
import { shortAddress } from '../utils/format'
import { readTrades, SOL_MINT } from './readTrades'
import type { WalletTrade } from './readTrades'
import { fetchQuotes, fetchSignatures, fetchTransaction } from './services'

const LOOK_BACK = 20
/** Enough to feel quick, and still gentle on the free connection. */
const AT_ONCE = 4
const RETRY_MS = 1_500
/** With more holes than this, a report would say wrong things. */
const MAX_UNREAD_SHARE = 0.1

export interface PastTrade extends ReportTrade {
  id: string
  signature: string
}

export interface WalletPeek {
  /** Newest first. */
  trades: PastTrade[]
  /** How many transactions were read. 0 means the wallet has none. */
  checked: number
  /** How many of those could not be read, so their trades are missing. */
  unread: number
  /** What each coin costs now, when it still has a price. */
  prices: Record<string, number>
}

interface PeekOptions {
  /** How many transactions to go back. */
  lookBack?: number
  /** From 0 to 1. */
  onProgress?: (share: number) => void
}

/** Null when it cannot be read, also not the second time. */
async function readOne(rpcUrl: string, signature: string) {
  for (const wait of [RETRY_MS, 0]) {
    const found = await fetchTransaction(rpcUrl, signature).catch(() => null)
    if (found) return found
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
  }
  return null
}

/** Reads what a wallet did last, so you can look before you copy. */
export async function peekWallet(
  rpcUrl: string,
  wallet: string,
  { lookBack = LOOK_BACK, onProgress }: PeekOptions = {},
): Promise<WalletPeek> {
  const signatures = await fetchSignatures(rpcUrl, wallet, lookBack)
  const worked = signatures.filter((item) => !item.err)
  if (worked.length === 0) {
    return { trades: [], checked: signatures.length, unread: 0, prices: {} }
  }

  const solPrice = (await fetchQuotes([SOL_MINT]))[SOL_MINT]?.priceUsd
  if (solPrice === undefined) throw new Error('no price for SOL')

  const trades: Omit<PastTrade, 'symbol'>[] = []
  let unread = 0
  for (let i = 0; i < worked.length; i += AT_ONCE) {
    const group = worked.slice(i, i + AT_ONCE)
    const answers = await Promise.all(
      group.map((item) => readOne(rpcUrl, item.signature)),
    )
    answers.forEach((transaction, index) => {
      const { signature, blockTime: listed } = group[index]
      const blockTime = listed ?? transaction?.blockTime
      // Without its time, a trade would land in 1970 and spoil the report.
      if (!transaction || !blockTime) {
        unread += 1
        return
      }
      for (const trade of readTrades(transaction, wallet, solPrice)) {
        trades.push({
          ...trade,
          id: `${signature}-${trade.mint}`,
          signature,
          at: new Date(blockTime * 1000).toISOString(),
        })
      }
    })
    if (unread > Math.max(1, worked.length * MAX_UNREAD_SHARE)) {
      throw new Error('too much of their history could not be read')
    }
    onProgress?.(Math.min(1, (i + AT_ONCE) / worked.length))
  }

  const mints = [...new Set(trades.map((trade) => trade.mint))]
  const quotes = mints.length > 0 ? await fetchQuotes(mints) : {}
  return {
    checked: signatures.length,
    unread,
    prices: Object.fromEntries(
      // Nobody can sell in an empty market, so its price says nothing. With it,
      // someone who sits on dead coins would look like a winner.
      Object.entries(quotes).flatMap(([mint, quote]) =>
        isDead(quote) ? [] : [[mint, quote.priceUsd]],
      ),
    ),
    trades: trades.map((trade) => ({
      ...trade,
      symbol: quotes[trade.mint]?.symbol ?? shortAddress(trade.mint),
    })),
  }
}

/** Every coin costs this much in a report, so traders can be compared. */
export const REPORT_SIZE_USD = 50

export interface WalletReport extends Report {
  checked: number
  unread: number
}

/** Goes further back, and works out how well they did. */
export async function studyWallet(
  rpcUrl: string,
  wallet: string,
  options: PeekOptions,
): Promise<WalletReport> {
  const { trades, prices, checked, unread } = await peekWallet(rpcUrl, wallet, options)
  return { ...makeReport(trades, prices, REPORT_SIZE_USD), checked, unread }
}

/** The middle buy, which one huge or tiny buy cannot pull away. */
export function usualBuyUsd(trades: WalletTrade[]): number | null {
  const paid = trades
    .flatMap((trade) =>
      trade.side === 'buy' && trade.paidUsd !== null ? [trade.paidUsd] : [],
    )
    .sort((a, b) => a - b)
  if (paid.length === 0) return null
  const middle = Math.floor(paid.length / 2)
  return paid.length % 2 === 1
    ? paid[middle]
    : (paid[middle - 1] + paid[middle]) / 2
}
