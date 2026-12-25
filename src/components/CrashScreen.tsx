import { Component } from 'react'
import type { ReactNode } from 'react'
import { STORAGE_KEY } from '../state/storage'
import { vault } from '../state/vault'
import { download } from '../utils/download'

/** What koda saved, as plain text. Null before it was unlocked. */
function savedText(): string | null {
  try {
    return vault.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** Shown instead of an empty page when something breaks. */
class CrashScreen extends Component<
  { children: ReactNode },
  { broken: boolean }
> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    if (!this.state.broken) return this.props.children
    const saved = savedText()
    return (
      <main className="crash">
        <h1>that was not supposed to happen.</h1>
        <p>
          koda ran into a mistake and stopped. your traders and trades are still
          saved in this browser.
        </p>
        <button
          type="button"
          className="primary large"
          onClick={() => location.reload()}
        >
          reload koda
        </button>
        {saved && (
          <button
            type="button"
            className="large"
            onClick={() => download('koda-old-data.txt', saved, 'text/plain')}
          >
            save a copy of my data
          </button>
        )}
        <p className="fine">
          still broken after that?{' '}
          <a
            href="https://github.com/alzhencs225/koda/issues"
            target="_blank"
            rel="noopener noreferrer"
          >
            tell us what you did
          </a>
          , but keep the copy to yourself. it has the wallets you follow in it.
        </p>
      </main>
    )
  }
}

export default CrashScreen
