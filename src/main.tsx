import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/onest'
import './styles/base.css'
import './styles/landing.css'
import './styles/app.css'
import './styles/live.css'
import './styles/motion.css'
import CrashScreen from './components/CrashScreen'
import LockScreen from './components/LockScreen'
import { openVault } from './state/vault'
import { trackPointer } from './utils/motion'

const root = createRoot(document.getElementById('root')!)

function show(content: ReactNode) {
  root.render(
    <StrictMode>
      <CrashScreen>{content}</CrashScreen>
    </StrictMode>,
  )
}

/** Loaded only after the vault is open, because it reads your saved data. */
async function showApp() {
  const { default: App } = await import('./App.tsx')
  show(<App />)
}

async function start() {
  // Another website could show koda inside itself, and trick you into clicking.
  if (window.top !== window.self) {
    show(
      <main className="lock-screen">
        <h1>koda does not run inside other websites.</h1>
        <a className="button primary" href={location.href} target="_blank" rel="noopener noreferrer">
          open koda
        </a>
      </main>,
    )
    return
  }
  trackPointer()
  if ((await openVault()) === 'open') await showApp()
  else show(<LockScreen onOpen={showApp} />)
}

void start()
