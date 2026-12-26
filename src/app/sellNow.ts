import { sellShare, withPrice } from '../engine/account'
import { fetchQuotes } from '../live/services'
import { updateAccount } from '../state/store'
import type { Position } from '../types/koda'

/** Shown when a sale could not go through. */
export const NO_PRICE =
  'could not get a fresh price, so nothing was sold. try again in a moment.'

/**
 * Sells pretend coins at a fresh price, since the last one may be old. A coin
 * without a price stays, and never holds up the others. Returns how many stay.
 */
export async function sellNow(
  positions: Position[],
  share = 1,
): Promise<number> {
  const mints = [...new Set(positions.map((position) => position.coinId))]
  const quotes = await fetchQuotes(mints)
  const priced = positions.filter((position) => quotes[position.coinId])
  if (priced.length === 0) throw new Error('no price')

  const now = new Date().toISOString()
  const reason = share < 1 ? `you sold ${share * 100}% of it` : 'you sold it'
  updateAccount('practice', (account) => {
    const coins = { ...account.coins }
    for (const [mint, quote] of Object.entries(quotes)) {
      coins[mint] = withPrice(coins[mint], quote)
    }
    return priced.reduce(
      (current, { id }) => sellShare(current, id, share, now, reason),
      { ...account, coins },
    )
  })
  return positions.length - priced.length
}
