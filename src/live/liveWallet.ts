import { buyCoin, withPrice } from '../engine/account'
import { dropPlan, syncLive } from '../engine/livePlan'
import { getBook } from '../state/realBook'
import { getState, updateAccount } from '../state/store'
import type { Targets } from '../types/koda'
import { fetchSolPrice, LAMPORTS } from './realTrade'
import { buyReal, KEEP_LAMPORTS } from './runReal'
import { fetchLamports, fetchQuotes } from './services'
import { addressOf, getConnection } from './wallet'

// Connects the live account to the wallet you linked.

export interface Balance {
  wallet: string
  sol: number
  usd: number
}

/** Reads the wallet, and brings the live account in line with it. */
export async function syncWallet(): Promise<Balance> {
  const wallet = addressOf(getConnection())
  if (!wallet) throw new Error('connect your wallet first')
  const [lamports, price] = await Promise.all([
    fetchLamports(getState().rpcUrl, wallet),
    fetchSolPrice(),
  ])
  if (addressOf(getConnection()) !== wallet) {
    throw new Error('your wallet changed')
  }
  const usdOf = (amount: number) => (Math.max(0, amount) / LAMPORTS) * price
  const now = new Date().toISOString()
  updateAccount('live', (account) =>
    syncLive(account, getBook(), usdOf(lamports - KEEP_LAMPORTS), now),
  )
  return { wallet, sol: lamports / LAMPORTS, usd: usdOf(lamports) }
}

/** A real buy you picked yourself. Your wallet asks before it happens. */
export async function buyOwn(
  mint: string,
  symbol: string,
  usd: number,
  targets: Targets,
): Promise<void> {
  const quote = (await fetchQuotes([mint]))[mint]
  if (!quote) throw new Error('could not get a fresh price')
  const id = `own-${crypto.randomUUID()}`
  const now = new Date().toISOString()
  updateAccount('live', (account) => {
    const coin = withPrice(account.coins[mint], quote)
    const coins = { ...account.coins, [mint]: coin }
    return buyCoin({ ...account, coins }, id, mint, usd, targets, now)
  })
  if (!getState().live.positions.some((item) => item.id === id)) {
    throw new Error('there is not enough sol in your wallet')
  }
  try {
    await buyReal({ mint, symbol, usd, positionId: id })
  } catch (error) {
    const status = getBook().trades.find((item) => item.positionId === id)?.status
    // Anything else may still have gone through, so it stays.
    if (!status || status === 'failed' || status === 'declined') {
      const why = (error as Error).message.toLowerCase()
      updateAccount('live', (account) => dropPlan(account, id, why))
    }
    throw error
  } finally {
    await syncWallet().catch(() => {})
  }
}
