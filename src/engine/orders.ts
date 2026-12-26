import type { Account, Order, Targets } from '../types/koda'
import { buyCoin, checkOwnBuy, isDead } from './account'

// Limit orders: buy a coin by itself once its price fell far enough. Practice
// only, because a real buy always needs your approval at that moment.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
export const MAX_ORDERS = 20

export const ordersOf = (account: Account): Order[] => account.orders ?? []

export function placeOrder(
  account: Account,
  order: { id: string; coinId: string; sizeUsd: number; dropPct: number },
  targets: Targets,
  now: string,
): Account {
  const { id, coinId, sizeUsd, dropPct } = order
  const coin = account.coins[coinId]
  if (!coin || dropPct <= 0 || dropPct >= 100) return account
  if (checkOwnBuy(account, sizeUsd)) return account
  if (ordersOf(account).length >= MAX_ORDERS) return account
  const next: Order = {
    id,
    coinId,
    symbol: coin.symbol,
    sizeUsd,
    priceUsd: coin.priceUsd * (1 - dropPct / 100),
    placedAt: now,
    targets,
  }
  return { ...account, orders: [next, ...ordersOf(account)] }
}

export const cancelOrder = (account: Account, id: string): Account => ({
  ...account,
  orders: ordersOf(account).filter((order) => order.id !== id),
})

/** Buys what reached its price, and forgets orders older than a week. */
export function fillOrders(account: Account, now: string): Account {
  return ordersOf(account).reduce((current, order) => {
    const age = new Date(now).getTime() - new Date(order.placedAt).getTime()
    if (age > WEEK_MS) return cancelOrder(current, order.id)
    const coin = current.coins[order.coinId]
    if (!coin || coin.priceUsd > order.priceUsd) return current
    // Without enough cash, or with an empty market, it keeps waiting.
    if (isDead(coin) || checkOwnBuy(current, order.sizeUsd)) return current
    return buyCoin(
      cancelOrder(current, order.id),
      order.id,
      order.coinId,
      order.sizeUsd,
      order.targets,
      now,
      'the price fell to your order',
    )
  }, account)
}
