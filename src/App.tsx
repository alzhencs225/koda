import AppShell from './app/AppShell'
import LandingPage from './landing/LandingPage'
import { useRoute } from './utils/useRoute'

function App() {
  const route = useRoute()
  return route.page === 'app' ? <AppShell tab={route.tab} /> : <LandingPage />
}

export default App
