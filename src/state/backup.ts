import type { AppState } from '../types/koda'
import { isAppState } from './storage'

/** The rpc address stays out, because it can contain a private key. */
export function makeBackup(state: AppState): string {
  return JSON.stringify({ ...state, rpcUrl: '' })
}

/**
 * Reads a backup file, or returns null when it is not one. Autopilot comes back
 * paused, so nothing trades before you have looked.
 */
export function readBackup(text: string, rpcUrl: string): AppState | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!isAppState(parsed)) return null
  return {
    ...parsed,
    rpcUrl,
    practice: { ...parsed.practice, autopilot: false },
    live: { ...parsed.live, autopilot: false },
  }
}
