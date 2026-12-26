import { useSyncExternalStore } from 'react'
import { createAccount } from '../engine/account'
import { createLiveAccount } from '../engine/livePlan'
import type { Account, AppState, Mode } from '../types/koda'
import { loadState, saveState, STORAGE_KEY } from './storage'
import { onVaultChange, onVaultFail } from './vault'

interface Snapshot {
  state: AppState
  /** Saved data existed but could not be read. */
  damaged: boolean
  /** Single things that could not be read and were left out. */
  dropped?: number
  /** The old text, when something in it could not be read. */
  raw?: string
  saveFailed: boolean
}

let snapshot: Snapshot = { ...loadState(), saveFailed: false }
const listeners = new Set<() => void>()
let diskFailed = false

function publish(next: Snapshot) {
  snapshot = next
  for (const listener of listeners) listener()
}

/** Every change goes through here, so nothing is shown without being saved. */
export function update(change: (state: AppState) => AppState) {
  const state = change(snapshot.state)
  if (state === snapshot.state) return
  const saveFailed = !saveState(state) || diskFailed
  publish({ ...snapshot, state, saveFailed })
}

export function updateAccount(
  mode: Mode,
  change: (account: Account) => Account,
) {
  update((state) => {
    const account = change(state[mode])
    return account === state[mode] ? state : { ...state, [mode]: account }
  })
}

// Another koda tab saved something. Show the same thing here, so the two never
// overwrite each other with old data.
onVaultChange((name) => {
  if (name !== STORAGE_KEY) return
  const loaded = loadState()
  if (!loaded.damaged) publish({ ...snapshot, ...loaded })
})

onVaultFail((failed) => {
  diskFailed = failed
  publish({ ...snapshot, saveFailed: failed })
})

/** Starts one account over. The other mode and the settings stay. */
export function resetAccount(mode: Mode, startUsd?: number) {
  snapshot = { ...snapshot, damaged: false, dropped: 0 }
  update((state) => {
    if (mode === 'live') return { ...state, live: createLiveAccount() }
    // How hard practice is stays the way you set it.
    const { gapPct } = state.practice
    const fresh = createAccount(startUsd)
    return { ...state, practice: { ...fresh, ...(gapPct !== undefined && { gapPct }) } }
  })
}

/** You read the note about things that were left out. */
export const hideDropped = () => publish({ ...snapshot, dropped: 0 })

export function getState(): AppState {
  return snapshot.state
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useKoda(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot)
}
