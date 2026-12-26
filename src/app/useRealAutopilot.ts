import { useEffect, useState } from 'react'
import { nextRealTrade } from '../engine/realPlan'
import { buyReal, LOST_MS, recheck, sellReal } from '../live/runReal'
import { addressOf, getConnection, useConnection } from '../live/wallet'
import { getBook } from '../state/realBook'
import { getState } from '../state/store'

const LOOK_MS = 2_000

/** Real autopilot. Always off when the page opens. */
export interface RealAutopilot {
  on: boolean
  change: (on: boolean) => void
}

/**
 * Makes the planned trades of the live account real. Each one opens your wallet, and
 * nothing happens until you approve it there.
 */
export function useRealAutopilot(): RealAutopilot {
  const [armed, setArmed] = useState<{ at: string; wallet: string } | null>(
    null,
  )
  const address = addressOf(useConnection())
  // Another wallet, or none, switches it off.
  const on = armed !== null && armed.wallet === address

  useEffect(() => {
    const look = () => void recheck().catch(() => {})
    look()
    // A trade without an answer gets one later, also without a reload.
    const timer = setInterval(look, LOST_MS)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!on || !armed) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function look() {
      const now = new Date().toISOString()
      const next = nextRealTrade(
        getState().live,
        getBook(),
        armed!.wallet,
        armed!.at,
        now,
      )
      try {
        if (next?.side === 'sell') await sellReal(next.buy)
        if (next?.side === 'buy') {
          const { id, coinId, symbol } = next.position
          await buyReal({ mint: coinId, symbol, usd: next.usd, positionId: id })
        }
      } catch {
        // The list of real trades already says what went wrong.
      }
      if (!stopped) timer = setTimeout(look, LOOK_MS)
    }
    void look()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [on, armed])

  return {
    on,
    change: (wanted) => {
      const wallet = addressOf(getConnection())
      setArmed(
        wanted && wallet ? { at: new Date().toISOString(), wallet } : null,
      )
    },
  }
}
