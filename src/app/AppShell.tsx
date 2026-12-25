import { useLayoutEffect } from 'react'
import Wordmark from '../components/Wordmark'
import {
  openPositions,
  STARTING_CASH_USD,
  totalValue,
} from '../engine/account'
import { addressOf, canTrade, useConnection } from '../live/wallet'
import { useBook } from '../state/realBook'
import { hideDropped, resetAccount, update, useKoda } from '../state/store'
import { ordersOf } from '../engine/orders'
import type { Mode } from '../types/koda'
import { formatSignedUsd } from '../utils/format'
import { download } from '../utils/download'
import type { Tab } from '../utils/useRoute'
import { useOnline } from '../utils/useOnline'
import { useTitle } from '../utils/useTitle'
import AutopilotTab from './AutopilotTab'
import LiveDesk from './LiveDesk'
import LiveGate from './LiveGate'
import MarketTab from './MarketTab'
import RulesTab from './RulesTab'
import SettingsTab from './SettingsTab'
import Toast from './Toast'
import TradersTab from './TradersTab'
import { useTradeAlerts } from './useAlerts'
import { useAutopilot } from './useAutopilot'
import { useBalance } from './useBalance'
import { usePrices } from './usePrices'
import { useRealAutopilot } from './useRealAutopilot'
import Welcome from './Welcome'

const TABS: Tab[] = ['autopilot', 'market', 'traders', 'rules', 'settings']
const MODES: Mode[] = ['practice', 'live']

/** For someone who wants to repair the old data by hand. */
const RawCopy = ({ text }: { text: string }) => (
  <button
    type="button"
    onClick={() => download('koda-old-data.txt', text, 'text/plain')}
  >
    save a copy
  </button>
)

function AppShell({ tab, coin }: { tab: Tab; coin?: string }) {
  const { state, damaged, dropped, raw, saveFailed } = useKoda()
  const { mode } = state
  const online = useOnline()
  const real = useRealAutopilot()
  const connection = useConnection()
  const { agreed } = useBook()
  const linked = agreed && canTrade(connection)
  const live = mode === 'live'
  // Live is never on by itself, whatever was saved.
  const account = live ? { ...state.live, autopilot: real.on } : state.practice

  // Real trades go on while you look at practice. Practice waits its turn.
  const practiceStatus = useAutopilot(
    'practice',
    !live && state.practice.autopilot,
  )
  const liveStatus = useAutopilot('live', real.on)
  const wallet = useBalance(addressOf(connection), linked && live, live)
  usePrices(
    mode,
    !account.autopilot &&
      openPositions(account).length + ordersOf(account).length > 0 &&
      (!live || linked),
  )

  useTradeAlerts(mode, account.activity[0])

  // Shows how you are doing in the browser tab while autopilot runs.
  const change = formatSignedUsd(totalValue(account) - STARTING_CASH_USD)
  useTitle(`${!live && account.autopilot ? change : tab} | koda.gg`)

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [tab])

  const isNew =
    account.follows.length === 0 &&
    account.activity.length === 0 &&
    ordersOf(account).length === 0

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
            change will replace it, so save a copy first.
          </p>
          {raw && <RawCopy text={raw} />}
          <button type="button" onClick={() => resetAccount(mode)}>
            reset now
          </button>
        </div>
      )}
      {Boolean(dropped) && (
        <div className="notice" role="alert">
          <p>
            {dropped} saved {dropped === 1 ? 'thing' : 'things'} could not be
            read and {dropped === 1 ? 'was' : 'were'} left out. everything else
            is still here.
          </p>
          {raw && <RawCopy text={raw} />}
          <button type="button" onClick={hideDropped}>
            ok
          </button>
        </div>
      )}
      {!online && (
        <p className="notice" role="alert">
          you are offline. prices stand still, and koda cannot see new trades or
          sell at your targets until you are back.
        </p>
      )}
      {saveFailed && (
        <p className="notice" role="alert">
          this browser is not letting koda save. your changes will be lost when
          you close the page.
        </p>
      )}

      <main className="app-main" key={mode}>
        {live && !linked && tab !== 'settings' ? (
          <LiveGate />
        ) : (
          <>
            {tab === 'autopilot' &&
              (live ? (
                <>
                  <LiveDesk
                    account={account}
                    real={real}
                    wallet={wallet}
                    status={liveStatus}
                  />
                  {isNew && <Welcome mode={mode} account={account} />}
                </>
              ) : isNew ? (
                <Welcome mode={mode} account={account} />
              ) : (
                <AutopilotTab
                  mode={mode}
                  account={account}
                  status={practiceStatus}
                />
              ))}
            {tab === 'market' && (
              <MarketTab key={coin} mode={mode} account={account} linked={coin} />
            )}
            {tab === 'traders' && <TradersTab mode={mode} account={account} />}
            {tab === 'rules' && <RulesTab mode={mode} account={account} />}
          </>
        )}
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
