import { getBook } from './realBook'
import { flushVault, vault, vaultMode } from './vault'

// Locks koda again when nobody touches it for a while. Only for people who sign
// in, because without a password there is nothing to ask for.

const KEY = 'koda_away'
/** In minutes. 0 means never. */
export const AWAY_CHOICES = [0, 5, 15, 60]
const CHECK_MS = 10_000
const MINUTE_MS = 60_000
/** A real trade gets this long to finish before koda locks anyway. */
const TRADE_MS = 10 * MINUTE_MS
const SIGNS_OF_LIFE = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']

/** Anything koda does not know counts as never. */
export function readAway(text: string | null): number {
  const minutes = Number(text)
  return AWAY_CHOICES.includes(minutes) ? minutes : 0
}

export const getAway = () => readAway(vault.getItem(KEY))
export const setAway = (minutes: number) => vault.setItem(KEY, String(minutes))

/** Saves what is still waiting, then forgets the key by loading the page again. */
export async function lockNow(): Promise<void> {
  await flushVault().catch(() => {})
  location.reload()
}

/** True while your wallet is asking you, or while a trade is on its way. */
export const isTrading = (now: number, trades = getBook().trades) =>
  trades.some(
    ({ status, at }) =>
      (status === 'asking' || status === 'sent') &&
      now - Date.parse(at) < TRADE_MS,
  )

export function shouldLock(idleMs: number, minutes: number): boolean {
  return minutes > 0 && idleMs >= minutes * MINUTE_MS
}

/** Starts watching. Call the answer to stop. */
export function watchAway(): () => void {
  let seenAt = Date.now()
  let locking = false

  function check() {
    const now = Date.now()
    if (locking || vaultMode() === 'device') return
    if (!shouldLock(now - seenAt, getAway()) || isTrading(now)) return
    locking = true
    void lockNow()
  }
  function alive() {
    // A computer that slept can wake up with a mouse move. That is too late.
    check()
    if (!locking) seenAt = Date.now()
  }

  const timer = setInterval(check, CHECK_MS)
  for (const name of SIGNS_OF_LIFE) {
    addEventListener(name, alive, { passive: true, capture: true })
  }
  document.addEventListener('visibilitychange', check)
  return () => {
    clearInterval(timer)
    for (const name of SIGNS_OF_LIFE) {
      removeEventListener(name, alive, { capture: true })
    }
    document.removeEventListener('visibilitychange', check)
  }
}
