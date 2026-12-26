import { useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import {
  finishedTrades,
  gapOf,
  openPositions,
  saleValue,
  startOf,
  totalValue,
} from '../engine/account'
import { ordersOf } from '../engine/orders'
import { ownRounds } from '../engine/replay'
import { updateAccount } from '../state/store'
import { fetchQuotes } from '../live/services'
import type { Account, ActivityItem, Mode, Position } from '../types/koda'
import {
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
  toneOf,
} from '../utils/format'
import { useGlide } from '../utils/motion'
import ActivityList from './ActivityList'
import BuyDialog from './BuyDialog'
import type { PickedCoin } from './BuyDialog'
import { describeStatus } from './describeStatus'
import Insights from './Insights'
import Numbers from './Numbers'
import Orders from './Orders'
import PlanTest from './PlanTest'
import { NO_PRICE, sellNow } from './sellNow'
import Trades from './Trades'
import type { LiveStatus } from './useAutopilot'
import ValueChart from './ValueChart'

interface AutopilotTabProps {
  mode: Mode
  account: Account
  status: LiveStatus
}

function AutopilotTab({
  mode,
  account,
  status,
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
  const results = finishedTrades(account.positions).map((item) => item.resultUsd)
  const wins = results.filter((result) => result > 0).length
  const average =
    results.reduce((sum, result) => sum + result, 0) / (results.length || 1)

  const value = totalValue(account)
  const shownValue = useGlide(value)
  const start = startOf(account)
  const change = value - start

  async function handleBuySkipped({ coinId }: ActivityItem) {
    if (!coinId) return
    setSellError(null)
    try {
      // A price that koda still remembers can be hours old.
      const quote = (await fetchQuotes([coinId]))[coinId]
      if (!quote) throw new Error('no price')
      setBuying({ id: coinId, quote })
    } catch {
      setSellError('could not get a price for that coin. try again in a moment.')
    }
  }

  function handleSell(positions: Position[]) {
    setSellError(null)
    sellNow(positions)
      .then((left) => {
        if (left === 0) return
        setSellError(
          `${left} ${left === 1 ? 'trade has' : 'trades have'} no price right now and ${left === 1 ? 'stays' : 'stay'} open. the rest is sold.`,
        )
      })
      .catch(() => setSellError(NO_PRICE))
  }

  return (
    <>
      <section className="cockpit" aria-label="overview">
        <div className="cockpit-top">
          <div>
            <p>
              total value
              <span className="paper-tag">pretend money</span>
            </p>
            <h1>{formatUsd(shownValue)}</h1>
            <p>
              <span className={toneOf(change)}>
                {formatSignedUsd(change)} (
                {formatSignedPercent((change / start) * 100)})
              </span>{' '}
              since you started
            </p>
          </div>
          {follows.length + open.length + ordersOf(account).length === 0 &&
          !autopilot ? (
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

        <ValueChart points={account.history} start={start} />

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
          <div>
            <dt>average trade</dt>
            <dd className={toneOf(average)}>{formatSignedUsd(average)}</dd>
          </div>
        </dl>

        <div className="cockpit-status">
          <span className={autopilot ? 'beacon on' : 'beacon'} />
          <p role="status">{describeStatus(account, status)}</p>
        </div>
      </section>

      {sellError && (
        <p className="error" role="alert">
          {sellError}
        </p>
      )}

      <Orders account={account} />

      <div className="split">
        <Trades
          account={account}
          positions={open}
          onSell={handleSell}
          onSellAll={() => setSellingAll(true)}
        />
        <ActivityList items={account.activity} onBuy={handleBuySkipped} />
      </div>

      <Numbers account={account} />
      <Insights account={account} />
      {results.length > 0 && (
        <section className="panel" aria-label="selling plans">
          <PlanTest yours rounds={ownRounds(account.positions, gapOf(account))} />
        </section>
      )}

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

export default AutopilotTab
