import { shortAddress } from '../utils/format'
import { readTrades, SOL_MINT } from './readTrades'
import type { WalletTrade } from './readTrades'
import { fetchQuotes, fetchSignatures, fetchTransaction } from './services'

const LOOK_BACK = 20
/** Enough to feel quick, and still gentle on the free connection. */
const AT_ONCE = 4

export interface PastTrade extends WalletTrade {
  id: string
  symbol: string
  signature: string
  at: string
}

export interface WalletPeek {
  /** Newest first. */
  trades: PastTrade[]
  /** How many transactions were read. 0 means the wallet has none. */
  checked: number
}

/** Reads what a wallet did last, so you can look before you copy. */
export async function peekWallet(
  rpcUrl: string,
  wallet: string,
): Promise<WalletPeek> {
  const signatures = await fetchSignatures(rpcUrl, wallet, LOOK_BACK)
  const worked = signatures.filter((item) => !item.err)
  if (worked.length === 0) return { trades: [], checked: signatures.length }

  const solPrice = (await fetchQuotes([SOL_MINT]))[SOL_MINT]?.priceUsd
  if (solPrice === undefined) throw new Error('no price for SOL')

  const trades: Omit<PastTrade, 'symbol'>[] = []
  for (let i = 0; i < worked.length; i += AT_ONCE) {
    const group = worked.slice(i, i + AT_ONCE)
    const answers = await Promise.all(
      group.map((item) => fetchTransaction(rpcUrl, item.signature)),
    )
    answers.forEach((transaction, index) => {
      if (!transaction) return
      const { signature, blockTime } = group[index]
      for (const trade of readTrades(transaction, wallet, solPrice)) {
        trades.push({
          ...trade,
          id: `${signature}-${trade.mint}`,
          signature,
          at: new Date((blockTime ?? 0) * 1000).toISOString(),
        })
      }
    })
  }

  const mints = [...new Set(trades.map((trade) => trade.mint))]
  const quotes = mints.length > 0 ? await fetchQuotes(mints) : {}
  return {
    checked: signatures.length,
    trades: trades.map((trade) => ({
      ...trade,
      symbol: quotes[trade.mint]?.symbol ?? shortAddress(trade.mint),
    })),
  }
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
