import { useEffect, useState } from 'react'
import { syncWallet } from '../live/liveWallet'
import type { Balance } from '../live/liveWallet'
import { reconnect } from '../live/wallet'
import { useBook } from '../state/realBook'

const LOOK_MS = 30_000

export interface WalletBalance {
  /** Null until it was read. */
  balance: Balance | null
  failed: boolean
}

/** Links the wallet from last time, and keeps an eye on what is in it. */
export function useBalance(
  address: string | null,
  wanted: boolean,
  live: boolean,
) {
  const [found, setFound] = useState<WalletBalance>({
    balance: null,
    failed: false,
  })
  // A trade that changes is a good moment to look again.
  const [latest] = useBook().trades
  const moment = latest ? `${latest.id} ${latest.status}` : ''

  // Practice never talks to a wallet.
  useEffect(() => (live ? reconnect() : undefined), [live])

  useEffect(() => {
    if (!address || !wanted) return
    let gone = false
    const look = () =>
      syncWallet()
        .then((balance) => !gone && setFound({ balance, failed: false }))
        .catch(
          () => !gone && setFound(({ balance }) => ({ balance, failed: true })),
        )
    void look()
    const timer = setInterval(look, LOOK_MS)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [address, wanted, moment])

  return found.balance?.wallet === address ? found : { ...found, balance: null }
}
