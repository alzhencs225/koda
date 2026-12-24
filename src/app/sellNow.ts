import { sellShare, withPrice } from '../engine/account'
import { fetchQuotes } from '../live/services'
import { updateAccount } from '../state/store'
import type { Mode, Position } from '../types/koda'

/** Shown when a sale could not go through. */
export const NO_PRICE =
  'could not get a fresh price, so nothing was sold. try again in a moment.'

/** Sells at a fresh price in live mode, since the last one may be old. */
export async function sellNow(mode: Mode, positions: Position[], share = 1) {
  const mints = [...new Set(positions.map((position) => position.coinId))]
  const quotes = mode === 'live' ? await fetchQuotes(mints) : {}
  if (mode === 'live' && mints.some((mint) => !quotes[mint])) {
    throw new Error('no price')
  }

  const now = new Date().toISOString()
  const reason = share < 1 ? `you sold ${share * 100}% of it` : 'you sold it'
  updateAccount(mode, (account) => {
    const coins = { ...account.coins }
    for (const [mint, quote] of Object.entries(quotes)) {
      coins[mint] = withPrice(coins[mint], quote)
    }
    return positions.reduce(
      (current, { id }) => sellShare(current, id, share, now, reason),
      { ...account, coins },
    )
  })
}
