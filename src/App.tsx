import { lazy, Suspense, useEffect } from 'react'
import LandingPage from './landing/LandingPage'
import LegalPage from './landing/LegalPage'
import { watchAway } from './state/awayLock'
import { useRoute } from './utils/useRoute'

// The app is its own download, so the website shows up sooner.
const loadApp = () => import('./app/AppShell')
const AppShell = lazy(loadApp)

function App() {
  const route = useRoute()

  // Get the app ready while someone reads, so opening it feels instant.
  useEffect(() => {
    const timer = setTimeout(() => loadApp().catch(() => {}), 2_000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(watchAway, [])

  if (route.page === 'landing') return <LandingPage />
  if (route.page !== 'app') return <LegalPage kind={route.page} />
  return (
    <Suspense fallback={<p className="opening" role="status">opening koda</p>}>
      <AppShell tab={route.tab} address={route.linked} />
    </Suspense>
  )
}

export default App
