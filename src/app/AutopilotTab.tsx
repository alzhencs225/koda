import { useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import {
  openPositions,
  resultOf,
  saleValue,
  sellPosition,
  STARTING_CASH_USD,
  totalValue,
  withPrice,
} from '../engine/account'
import { fetchQuotes } from '../live/services'
import { updateAccount } from '../state/store'
import type { Account, Mode, Position } from '../types/koda'
import {
  formatSignedPercent,
  formatSignedUsd,
  formatTime,
  formatUsd,
  toneOf,
} from '../utils/format'
import { useGlide } from '../utils/motion'
import ActivityList from './ActivityList'
import Insights from './Insights'
import OpenTrades from './OpenTrades'
import type { LiveStatus } from './useAutopilot'
import ValueChart from './ValueChart'

interface AutopilotTabProps {
  mode: Mode
  account: Account
  status: LiveStatus
}

/** Sells at a fresh price in live mode, since the last one may be old. */
async function sell(mode: Mode, positions: Position[]) {
  const mints = [...new Set(positions.map((position) => position.coinId))]
  const quotes = mode === 'live' ? await fetchQuotes(mints) : {}
  if (mode === 'live' && mints.some((mint) => !quotes[mint])) {
    throw new Error('no price')
  }

  const now = new Date().toISOString()
  updateAccount(mode, (account) => {
    const coins = { ...account.coins }
    for (const [mint, quote] of Object.entries(quotes)) {
      coins[mint] = withPrice(coins[mint], quote)
    }
    return positions.reduce(
      (current, { id }) => sellPosition(current, id, now, 'you sold it'),
      { ...account, coins },
    )
  })
}

function AutopilotTab({ mode, account, status }: AutopilotTabProps) {
  const [sellingAll, setSellingAll] = useState(false)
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

  function handleSell(positions: Position[]) {
    setSellError(null)
    sell(mode, positions).catch(() =>
      setSellError(
        'could not get a fresh price, so nothing was sold. try again in a moment.',
      ),
    )
  }

  return (
    <>
      <section className="cockpit" aria-label="overview">
        <div className="cockpit-top">
          <div>
            <p>total value,{' '}
              {mode === 'live' ? 'live with pretend cash' : 'practice cash'}</p>
            <h1>{formatUsd(shownValue)}</h1>
            <p>
              <span className={toneOf(change)}>
                {formatSignedUsd(change)} (
                {formatSignedPercent((change / STARTING_CASH_USD) * 100)})
              </span>{' '}
              since you started
            </p>
          </div>
          {follows.length === 0 ? (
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

        <p className="cockpit-status" role="status">
          <span className={autopilot ? 'beacon on' : 'beacon'} />
          {describe(mode, account, status)}
        </p>
      </section>

      {sellError && (
        <p className="error" role="alert">
          {sellError}
        </p>
      )}

      <div className="split">
        <OpenTrades
          mode={mode}
          account={account}
          positions={open}
          onSell={handleSell}
          onSellAll={() => setSellingAll(true)}
        />
        <ActivityList items={account.activity} />
      </div>

      <Insights account={account} />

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
  if (names.length === 0) return 'you are not copying anyone right now.'
  if (!account.autopilot) return 'paused. nothing is bought or sold.'

  const copying = `copying ${listNames(names)} while this page is open.`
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
