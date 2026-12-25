import { useEffect, useLayoutEffect, useState } from 'react'
import Wordmark from '../components/Wordmark'
import { STARTING_CASH_USD, totalValue } from '../engine/account'
import { resetAccount, update, useKoda } from '../state/store'
import type { Mode } from '../types/koda'
import { formatSignedUsd } from '../utils/format'
import type { Tab } from '../utils/useRoute'
import AutopilotTab from './AutopilotTab'
import MarketTab from './MarketTab'
import RealDesk from './RealDesk'
import RulesTab from './RulesTab'
import SettingsTab from './SettingsTab'
import Toast from './Toast'
import TradersTab from './TradersTab'
import { useTradeAlerts } from './useAlerts'
import { useAutopilot } from './useAutopilot'
import { useRealAutopilot } from './useRealAutopilot'
import Welcome from './Welcome'

const TABS: Tab[] = ['autopilot', 'market', 'traders', 'rules', 'settings']
const MODES: Mode[] = ['practice', 'live']

function AppShell({ tab }: { tab: Tab }) {
  const { state, damaged, saveFailed } = useKoda()
  const { mode } = state
  const account = state[mode]
  const [speed, setSpeed] = useState(1)
  const liveStatus = useAutopilot(mode, account.autopilot, speed)

  const real = useRealAutopilot()

  useTradeAlerts(state.live.activity[0])

  // Shows how you are doing in the browser tab while autopilot runs.
  const change = formatSignedUsd(totalValue(account) - STARTING_CASH_USD)
  useEffect(() => {
    if (!account.autopilot) return
    const title = document.title
    document.title = `${change} | koda.gg`
    return () => {
      document.title = title
    }
  }, [account.autopilot, change])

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
        {tab === 'autopilot' && mode === 'live' && (
          <RealDesk
            real={real}
            autopilot={account.autopilot}
            checkedAt={liveStatus.checkedAt}
          />
        )}
        {tab === 'autopilot' &&
          (isNew ? (
            <Welcome mode={mode} account={account} />
          ) : (
            <AutopilotTab
              mode={mode}
              account={account}
              status={liveStatus}
              speed={speed}
              onSpeed={setSpeed}
            />
          ))}
        {tab === 'market' && <MarketTab mode={mode} account={account} />}
        {tab === 'traders' && <TradersTab mode={mode} account={account} />}
        {tab === 'rules' && <RulesTab mode={mode} account={account} />}
        {tab === 'settings' && (
          <SettingsTab mode={mode} rpcUrl={state.rpcUrl} />
        )}
      </main>
      {tab !== 'autopilot' && (
        <Toast key={`toast-${mode}`} latest={account.activity[0]} />
      )}
    </div>
  )
}

export default AppShell
