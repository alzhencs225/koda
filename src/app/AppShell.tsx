import { useLayoutEffect } from 'react'
import Credit from '../components/Credit'
import Wordmark from '../components/Wordmark'
import {
  openPositions,
  startOf,
  totalValue,
} from '../engine/account'
import { addressOf, canTrade, useConnection } from '../live/wallet'
import { usePrefs, wearPrefs } from '../state/prefs'
import { useBook } from '../state/realBook'
import {
  hideDropped,
  resetAccount,
  update,
  updateAccount,
  useKoda,
} from '../state/store'
import { ordersOf } from '../engine/orders'
import type { Mode } from '../types/koda'
import { formatSignedUsd } from '../utils/format'
import { NOTICE_URL, REPO_URL } from '../utils/credit'
import { download } from '../utils/download'
import { TABS } from '../utils/useRoute'
import type { Tab } from '../utils/useRoute'
import { useOnline } from '../utils/useOnline'
import { useTitle } from '../utils/useTitle'
import AutopilotTab from './AutopilotTab'
import LiveDesk from './LiveDesk'
import LiveGate from './LiveGate'
import MarketTab from './MarketTab'
import PriceAlerts from './PriceAlerts'
import RulesTab from './RulesTab'
import SettingsTab from './SettingsTab'
import Toast from './Toast'
import TradersTab from './TradersTab'
import { useTradeAlerts } from './useAlerts'
import { useAutopilot } from './useAutopilot'
import { useBalance } from './useBalance'
import { usePrices } from './usePrices'
import { useRealAutopilot } from './useRealAutopilot'
import { useShortcuts } from './useShortcuts'
import Welcome from './Welcome'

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

function AppShell({ tab, address }: { tab: Tab; address?: string }) {
  const { state, damaged, dropped, raw, saveFailed } = useKoda()
  const { mode } = state
  const online = useOnline()
  const real = useRealAutopilot()
  const prefs = usePrefs()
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

  // A skipped buy is no news, and it must not hide a sale that came before it.
  const latest = account.activity.find((item) => item.outcome !== 'skipped')
  useTradeAlerts(mode, latest)
  useShortcuts(prefs.keys === 'on', () => {
    // Real money is never one key away.
    if (live) return
    updateAccount('practice', (current) => ({
      ...current,
      autopilot: !current.autopilot,
    }))
  })

  // Shows how you are doing in the browser tab while autopilot runs.
  const change = formatSignedUsd(totalValue(account) - startOf(account))
  const showsChange = !live && account.autopilot && prefs.money === 'shown'
  useTitle(`${showsChange ? change : tab} | koda.gg`)

  useLayoutEffect(() => wearPrefs(prefs), [prefs])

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

      <PriceAlerts />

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
              <MarketTab
                key={address}
                mode={mode}
                account={account}
                linked={address}
              />
            )}
            {tab === 'traders' && (
              <TradersTab mode={mode} account={account} linked={address} />
            )}
            {tab === 'rules' && <RulesTab mode={mode} account={account} />}
          </>
        )}
        {tab === 'settings' && (
          <SettingsTab mode={mode} account={account} rpcUrl={state.rpcUrl} />
        )}
      </main>
      <footer className="app-foot">
        <Credit />
        <nav aria-label="about koda">
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
            source code
          </a>
          <a href={NOTICE_URL} target="_blank" rel="noopener noreferrer">
            make your own koda
          </a>
          <a href="#/privacy">privacy</a>
          <a href="#/terms">terms</a>
        </nav>
      </footer>
      {tab !== 'autopilot' && (
        <Toast key={`toast-${mode}`} latest={latest} />
      )}
    </div>
  )
}

export default AppShell
