import { lazy, Suspense, useEffect } from 'react'
import LandingPage from './landing/LandingPage'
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

  if (route.page !== 'app') return <LandingPage />
  return (
    <Suspense fallback={null}>
      <AppShell tab={route.tab} coin={route.coin} />
    </Suspense>
  )
}

export default App
