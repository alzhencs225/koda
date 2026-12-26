import { useSyncExternalStore } from 'react'
import { onVaultChange, vault } from './vault'

// How koda looks and sounds in this browser. Nothing here changes a trade.

export const PREFS_KEY = 'koda_prefs'

/** Every setting with its choices. The first one is what koda starts with. */
export const CHOICES = {
  accent: ['yellow', 'green', 'blue', 'pink', 'orange', 'white'],
  background: ['black', 'dim', 'blue night'],
  /** Colors for up and down. Not everyone can tell green from red. */
  tones: ['green and red', 'blue and orange'],
  size: ['normal', 'small', 'large'],
  motion: ['on', 'off'],
  money: ['shown', 'blurred'],
  sound: ['off', 'on'],
  keys: ['on', 'off'],
} as const

export type Prefs = {
  [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number]
}
type Name = keyof Prefs

const NAMES = Object.keys(CHOICES) as Name[]

/** Anything koda does not know becomes the normal choice. */
export function readPrefs(text: string | null): Prefs {
  let saved: Record<string, unknown> = {}
  try {
    const parsed: unknown = JSON.parse(text ?? '{}')
    if (typeof parsed === 'object' && parsed !== null) {
      saved = parsed as Record<string, unknown>
    }
  } catch {
    // Not readable, so everything goes back to normal.
  }
  return Object.fromEntries(
    NAMES.map((name) => {
      const options: readonly string[] = CHOICES[name]
      const value = Object.hasOwn(saved, name) ? saved[name] : undefined
      return [name, options.find((option) => option === value) ?? options[0]]
    }),
  ) as Prefs
}

function load(): Prefs {
  try {
    return readPrefs(vault.getItem(PREFS_KEY))
  } catch {
    return readPrefs(null)
  }
}

let prefs = load()
const listeners = new Set<() => void>()

function publish(next: Prefs) {
  prefs = next
  for (const listener of listeners) listener()
}

onVaultChange((name) => {
  if (name === PREFS_KEY) publish(load())
})

export const getPrefs = () => prefs

export function setPref<K extends Name>(name: K, value: Prefs[K]) {
  const next = { ...prefs, [name]: value }
  try {
    vault.setItem(PREFS_KEY, JSON.stringify(next))
  } catch {
    // Storage is blocked. It still works until the page closes.
  }
  publish(next)
}

export function usePrefs(): Prefs {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getPrefs)
}

/** The choices that the style sheets read, as data attributes on the page. */
const STYLED: Name[] = ['accent', 'background', 'tones', 'size', 'motion', 'money']

/** Puts your look on the page. Call the answer to take it off again. */
export function wearPrefs(next: Prefs): () => void {
  const { dataset } = document.documentElement
  for (const name of STYLED) dataset[name] = next[name].replaceAll(' ', '-')
  return () => {
    for (const name of STYLED) delete dataset[name]
  }
}
