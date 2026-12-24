import { useLayoutEffect } from 'react'
import Wordmark from '../components/Wordmark'
import { resetAccount, update, useKoda } from '../state/store'
import type { Mode } from '../types/koda'
import type { Tab } from '../utils/useRoute'
import AutopilotTab from './AutopilotTab'
import RulesTab from './RulesTab'
import SettingsTab from './SettingsTab'
import TradersTab from './TradersTab'
import { useAutopilot } from './useAutopilot'
import Welcome from './Welcome'

const TABS: Tab[] = ['autopilot', 'traders', 'rules', 'settings']
const MODES: Mode[] = ['practice', 'live']

function AppShell({ tab }: { tab: Tab }) {
  const { state, damaged, saveFailed } = useKoda()
  const { mode } = state
  const account = state[mode]
  const liveStatus = useAutopilot(mode, account.autopilot)

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [tab])

  const isNew = account.follows.length === 0 && account.activity.length === 0

  return (
    <div className="app">
      <header className="app-bar">
        <Wordmark href="#/" />
        <nav className="tabs" aria-label="app">
          {TABS.map((id) => (
            <a
              key={id}
              href={`#/app/${id}`}
              aria-current={tab === id ? 'page' : undefined}
            >
              {tab === id && <span className="tab-pill" />}
              <span>{id}</span>
            </a>
          ))}
        </nav>
        <div className="modes" role="group" aria-label="mode" data-mode={mode}>
          {MODES.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => update((current) => ({ ...current, mode: id }))}
            >
              {id}
            </button>
          ))}
        </div>
      </header>

      {damaged && (
        <div className="notice" role="alert">
          <p>
            your saved data could not be read, so koda started fresh. your next
            change will replace it.
          </p>
          <button type="button" onClick={() => resetAccount(mode)}>
            reset now
          </button>
        </div>
      )}
      {saveFailed && (
        <p className="notice" role="alert">
          this browser is not letting koda save. your changes will be lost when
          you close the page.
        </p>
      )}

      <main className="app-main" key={mode}>
        {tab === 'autopilot' &&
          (isNew ? (
            <Welcome mode={mode} />
          ) : (
            <AutopilotTab mode={mode} account={account} status={liveStatus} />
          ))}
        {tab === 'traders' && <TradersTab mode={mode} account={account} />}
        {tab === 'rules' && <RulesTab mode={mode} account={account} />}
        {tab === 'settings' && (
          <SettingsTab mode={mode} rpcUrl={state.rpcUrl} />
        )}
      </main>
    </div>
  )
}

export default AppShell
