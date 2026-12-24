import { useSyncExternalStore } from 'react'
import { createAccount } from '../engine/account'
import type { Account, AppState, Mode } from '../types/koda'
import { loadState, saveState, STORAGE_KEY } from './storage'

interface Snapshot {
  state: AppState
  /** Saved data existed but could not be read. */
  damaged: boolean
  saveFailed: boolean
}

let snapshot: Snapshot = { ...loadState(), saveFailed: false }
const listeners = new Set<() => void>()

function publish(next: Snapshot) {
  snapshot = next
  for (const listener of listeners) listener()
}

/** Every change goes through here, so nothing is shown without being saved. */
export function update(change: (state: AppState) => AppState) {
  const state = change(snapshot.state)
  if (state === snapshot.state) return
  publish({ ...snapshot, state, saveFailed: !saveState(state) })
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
addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return
  const loaded = loadState()
  if (!loaded.damaged) publish({ ...snapshot, ...loaded })
})

/** Starts one account over. The other mode and the settings stay. */
export function resetAccount(mode: Mode) {
  snapshot = { ...snapshot, damaged: false }
  update((state) => ({ ...state, [mode]: createAccount() }))
}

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
