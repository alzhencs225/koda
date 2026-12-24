import { useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import {
  openPositions,
  resultOf,
  saleValue,
  STARTING_CASH_USD,
  totalValue,
} from '../engine/account'
import { updateAccount } from '../state/store'
import { fetchQuotes } from '../live/services'
import type { Account, ActivityItem, Mode, Position } from '../types/koda'
import {
  formatSignedPercent,
  formatSignedUsd,
  formatTime,
  formatUsd,
  toneOf,
} from '../utils/format'
import { useGlide } from '../utils/motion'
import ActivityList from './ActivityList'
import BuyDialog from './BuyDialog'
import type { PickedCoin } from './BuyDialog'
import Insights from './Insights'
import { NO_PRICE, sellNow } from './sellNow'
import Trades from './Trades'
import type { LiveStatus } from './useAutopilot'
import ValueChart from './ValueChart'

interface AutopilotTabProps {
  mode: Mode
  account: Account
  status: LiveStatus
  /** Practice only: how fast the made-up market moves. */
  speed: number
  onSpeed: (speed: number) => void
}

const SPEEDS = [1, 2, 5]

function AutopilotTab({
  mode,
  account,
  status,
  speed,
  onSpeed,
}: AutopilotTabProps) {
  const [sellingAll, setSellingAll] = useState(false)
  const [buying, setBuying] = useState<PickedCoin | null>(null)
  const [sellError, setSellError] = useState<string | null>(null)

  const { autopilot, follows } = account
  const open = openPositions(account)
  const invested = open.reduce(
    (sum, position) => sum + saleValue(account, position),
    0,
  )
  const results = account.positions.flatMap((item) => resultOf(item) ?? [])
  const wins = results.filter((result) => result > 0).length

  const value = totalValue(account)
  const shownValue = useGlide(value)
  const change = value - STARTING_CASH_USD

  async function handleBuySkipped({ coinId }: ActivityItem) {
    if (!coinId) return
    setSellError(null)
    try {
      const quote =
        account.coins[coinId] ?? (await fetchQuotes([coinId]))[coinId]
      if (!quote) throw new Error('no price')
      setBuying({ id: coinId, quote })
    } catch {
      setSellError('could not get a price for that coin. try again in a moment.')
    }
  }

  function handleSell(positions: Position[]) {
    setSellError(null)
    sellNow(mode, positions).catch(() => setSellError(NO_PRICE))
  }

  return (
    <>
      <section className="cockpit" aria-label="overview">
        <div className="cockpit-top">
          <div>
            <p>
              total value,{' '}
              {mode === 'live' ? 'live with pretend cash' : 'practice cash'}
            </p>
            <h1>{formatUsd(shownValue)}</h1>
            <p>
              <span className={toneOf(change)}>
                {formatSignedUsd(change)} (
                {formatSignedPercent((change / STARTING_CASH_USD) * 100)})
              </span>{' '}
              since you started
            </p>
          </div>
          {follows.length === 0 && open.length === 0 && !autopilot ? (
            <a className="button primary large" href="#/app/traders">
              pick a trader
            </a>
          ) : (
            <button
              type="button"
              className={autopilot ? 'large' : 'primary large'}
              onClick={() =>
                updateAccount(mode, (current) => ({
                  ...current,
                  autopilot: !current.autopilot,
                }))
              }
            >
              {autopilot ? 'pause autopilot' : 'start autopilot'}
            </button>
          )}
        </div>

        <ValueChart points={account.history} start={STARTING_CASH_USD} />

        <dl className="stats">
          <div>
            <dt>cash</dt>
            <dd>{formatUsd(account.cashUsd)}</dd>
          </div>
          <div>
            <dt>in trades</dt>
            <dd>{formatUsd(invested)}</dd>
          </div>
          <div>
            <dt>trades won</dt>
            <dd>
              {results.length === 0 ? 'none yet' : `${wins} of ${results.length}`}
            </dd>
          </div>
        </dl>

        <div className="cockpit-status">
          <span className={autopilot ? 'beacon on' : 'beacon'} />
          <p role="status">{describe(mode, account, status)}</p>
          {mode === 'practice' && (
            <div className="chips small" role="group" aria-label="market speed">
              {SPEEDS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={speed === option}
                  onClick={() => onSpeed(option)}
                >
                  {option}x
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {sellError && (
        <p className="error" role="alert">
          {sellError}
        </p>
      )}

      <div className="split">
        <Trades
          mode={mode}
          account={account}
          positions={open}
          onSell={handleSell}
          onSellAll={() => setSellingAll(true)}
        />
        <ActivityList items={account.activity} onBuy={handleBuySkipped} />
      </div>

      <Insights account={account} />

      {buying && (
        <BuyDialog
          mode={mode}
          account={account}
          coin={buying}
          onClose={() => setBuying(null)}
        />
      )}
      {sellingAll && (
        <ConfirmDialog
          title="sell everything?"
          confirmLabel="sell everything"
          onClose={() => setSellingAll(false)}
          onConfirm={() => handleSell(open)}
        >
          <p>
            this closes your {open.length} open trades at the current price.
            autopilot stays {autopilot ? 'on' : 'paused'}.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

function describe(mode: Mode, account: Account, status: LiveStatus): string {
  const names = account.follows
    .filter((follow) => follow.active)
    .map((follow) => follow.name)
  if (names.length === 0 && openPositions(account).length === 0) {
    return 'you are not copying anyone right now.'
  }
  if (!account.autopilot) return 'paused. nothing is bought or sold for you.'

  const copying =
    names.length === 0
      ? 'watching your open trades while this page is open.'
      : `copying ${listNames(names)} while this page is open.`
  if (status.elsewhere) {
    return 'autopilot is running in another koda tab. it moves here when you close that one.'
  }
  if (mode === 'practice') return copying
  if (status.problem) {
    return `${copying} the last check failed (${status.problem}), trying again soon.`
  }
  if (!status.checkedAt) return `${copying} making the first check.`
  return `${copying} last checked ${formatTime(status.checkedAt)}.`
}

function listNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`
}

export default AutopilotTab
