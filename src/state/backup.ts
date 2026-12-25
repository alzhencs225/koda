import { upgradeMarket } from '../engine/livePlan'
import type { AppState } from '../types/koda'
import { isSealed, seal, unseal } from './seal'
import { fillIn, isAppState } from './storage'

const LABEL = 'koda backup'

/** The rpc address stays out, because it can contain a private key. */
export function makeBackup(state: AppState): string {
  return JSON.stringify({ ...state, rpcUrl: '' })
}

/** The same, but only your password can open it. */
export async function lockBackup(
  state: AppState,
  password: string,
): Promise<string> {
  return JSON.stringify(await seal(makeBackup(state), password, LABEL))
}

export function isLockedBackup(text: string): boolean {
  try {
    return isSealed(JSON.parse(text))
  } catch {
    return false
  }
}

/** Null when the password is wrong or the file was changed. */
export async function unlockBackup(
  text: string,
  password: string,
): Promise<string | null> {
  const parsed: unknown = JSON.parse(text)
  return isSealed(parsed) ? unseal(parsed, password, LABEL) : null
}

/**
 * Reads a backup file, or returns null when it is not one. It opens in practice
 * with autopilot paused, so nothing trades before you have looked.
 */
export function readBackup(text: string, rpcUrl: string): AppState | null {
  let parsed: unknown
  try {
    parsed = fillIn(JSON.parse(text))
  } catch {
    return null
  }
  if (!isAppState(parsed)) return null
  const state = upgradeMarket(parsed)
  return {
    ...state,
    mode: 'practice',
    rpcUrl,
    practice: { ...state.practice, autopilot: false },
    live: { ...state.live, autopilot: false },
  }
}
