import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Tab = 'autopilot' | 'market' | 'traders' | 'rules' | 'settings'

export type Route = { page: 'landing' } | { page: 'app'; tab: Tab }

const TABS: readonly Tab[] = [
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
function parseRoute(hash: string): Route {
  const [root, name] = hash.replace(/^#\/?/, '').split('/')
  if (root !== 'app') return { page: 'landing' }
  return { page: 'app', tab: TABS.find((tab) => tab === name) ?? 'autopilot' }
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
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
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
