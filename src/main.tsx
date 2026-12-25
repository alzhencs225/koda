import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/onest'
import './styles/base.css'
import './styles/landing.css'
import './styles/app.css'
import './styles/live.css'
import App from './App.tsx'
import CrashScreen from './components/CrashScreen'
import { trackPointer } from './utils/motion'

trackPointer()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
)
