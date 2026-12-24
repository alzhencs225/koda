import { Component } from 'react'
import type { ReactNode } from 'react'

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
        <p className="fine">
          still broken after that?{' '}
          <a href="https://github.com/alzhencs225/koda/issues">
            tell us what you did
          </a>
          .
        </p>
      </main>
    )
  }
}

export default CrashScreen
