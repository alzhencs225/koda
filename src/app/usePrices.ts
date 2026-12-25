import { useEffect } from 'react'
import { openPositions, recordValue, withPrice } from '../engine/account'
import { ordersOf } from '../engine/orders'
import { fetchQuotes } from '../live/services'
import { getState, updateAccount } from '../state/store'
import type { Mode } from '../types/koda'

const LOOK_MS = 15_000

/** Keeps prices moving while autopilot is paused. Nothing is bought or sold. */
export function usePrices(mode: Mode, wanted: boolean) {
  useEffect(() => {
    if (!wanted) return
    let gone = false
    async function look() {
      if (document.hidden) return
      const account = getState()[mode]
      const mints = [...openPositions(account), ...ordersOf(account)].map(
        (item) => item.coinId,
      )
      const quotes = await fetchQuotes([...new Set(mints)])
      if (gone) return
      updateAccount(mode, (account) => {
        const coins = { ...account.coins }
        for (const [mint, quote] of Object.entries(quotes)) {
          coins[mint] = withPrice(coins[mint], quote)
        }
        return recordValue({ ...account, coins }, new Date().toISOString())
      })
    }
    const start = () => void look().catch(() => {})
    start()
    const timer = setInterval(start, LOOK_MS)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [mode, wanted])
}
