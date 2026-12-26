import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { prefersCalm } from './motion'
import { isSolanaAddress } from './validation'

export type Tab = 'autopilot' | 'market' | 'traders' | 'rules' | 'settings'

export type Route = { page: 'landing' | 'privacy' | 'terms' } | {
  page: 'app'
  tab: Tab
  /** A coin or a trader to open, from a link such as #/app/market/<address>. */
  linked?: string
}

export const TABS: readonly Tab[] = [
  'autopilot',
  'market',
  'traders',
  'rules',
  'settings',
]

/**
 * Pages live after the # in the address, such as #/app/rules. Any static host
 * can serve that without extra setup.
 */
export function parseRoute(hash: string): Route {
  const [root, name, address] = hash.replace(/^#\/?/, '').split('/')
  if (root === 'privacy' || root === 'terms') return { page: root }
  if (root !== 'app') return { page: 'landing' }
  const tab = TABS.find((item) => item === name) ?? 'autopilot'
  // Anyone can write a link, so only a plain address gets through.
  const opens = tab === 'market' || tab === 'traders'
  const known = opens && address && isSolanaAddress(address)
  return { page: 'app', tab, ...(known && { linked: address }) }
}

const keyOf = (route: Route) =>
  route.page === 'app' ? route.tab : route.page

let hash = location.hash
const listeners = new Set<() => void>()

function publish() {
  hash = location.hash
  for (const listener of listeners) listener()
}

window.addEventListener('hashchange', () => {
  const samePage = keyOf(parseRoute(hash)) === keyOf(parseRoute(location.hash))
  const calm = prefersCalm()
  if (samePage || calm || !document.startViewTransition) return publish()

  // Lets the browser blend the old page into the new one.
  const transition = document.startViewTransition(() => flushSync(publish))
  // A second click cuts the first blend short, which is fine.
  transition.ready.catch(() => {})
})

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, () => hash))
}
