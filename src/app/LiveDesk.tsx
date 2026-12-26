import { useState } from 'react'
import Dialog from '../components/Dialog'
import { saleValue } from '../engine/account'
import { realHoldings, spentToday, tradesToShow } from '../engine/realPlan'
import type { RealTrade } from '../engine/realPlan'
import { LAMPORTS } from '../live/realTrade'
import { recheck, sellReal } from '../live/runReal'
import { fetchQuotes } from '../live/services'
import { changeTrade, useBook } from '../state/realBook'
import type { Account, ActivityItem } from '../types/koda'
import {
  formatSignedPercent,
  formatTime,
  formatUsd,
  toneOf,
} from '../utils/format'
import { download } from '../utils/download'
import { isSignature } from '../utils/validation'
import ActivityList from './ActivityList'
import BuyDialog from './BuyDialog'
import type { PickedCoin } from './BuyDialog'
import { describeStatus } from './describeStatus'
import { realToCsv } from './finished'
import RealSetup from './RealSetup'
import type { LiveStatus } from './useAutopilot'
import type { WalletBalance } from './useBalance'
import type { RealAutopilot } from './useRealAutopilot'
import WalletConnectBar from './WalletConnectBar'

const SHOWN = 8
/** Below this there is not enough for a trade and its fees. */
const LOW_USD = 3
const sol = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 })

const STATUS: Record<RealTrade['status'], string> = {
  asking: 'look at your wallet',
  sent: 'on its way',
  done: 'done',
  failed: 'did not go through',
  declined: 'not sent',
  unsure: 'not sure',
}

interface LiveDeskProps {
  account: Account
  real: RealAutopilot
  wallet: WalletBalance
  status: LiveStatus
}

/** Real money: what is in your wallet, the switch and every real trade. */
function LiveDesk({ account, real, wallet, status }: LiveDeskProps) {
  const book = useBook()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [buying, setBuying] = useState<PickedCoin | null>(null)
  const holdings = new Set(realHoldings(book).map((trade) => trade.id))
  const used = spentToday(book, status.checkedAt ?? book.trades[0]?.at ?? '')

  async function handle(work: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (problem) {
      setError(`${(problem as Error).message.toLowerCase()}.`)
    }
    setBusy(false)
  }

  /** What selling a coin you hold would return, from the last known price. */
  function worthOf(trade: RealTrade): number | null {
    const position = account.positions.find(
      (item) => item.id === trade.positionId && !item.closedAt,
    )
    return position ? saleValue(account, position) : null
  }

  async function handleBuySkipped({ coinId }: ActivityItem) {
    if (!coinId) return
    await handle(async () => {
      const quote = (await fetchQuotes([coinId]))[coinId]
      if (!quote) throw new Error('could not get a price for that coin')
      setBuying({ id: coinId, quote })
    })
  }

  /** What a finished sale made, in SOL, all fees counted. */
  function resultOf(trade: RealTrade): number | null {
    const buy = book.trades.find((item) => item.id === trade.buyId)
    if (trade.lamports === undefined || buy?.lamports === undefined) return null
    return (trade.lamports + buy.lamports) / LAMPORTS
  }

  const results = book.trades.flatMap((trade) => resultOf(trade) ?? [])
  const total = results.reduce((sum, result) => sum + result, 0)
  const { balance, failed } = wallet

  return (
    <>
      <section className="cockpit" aria-label="overview">
        <div className="cockpit-top">
          <div>
            <p>
              in your wallet
              <span className="paper-tag">real money</span>
            </p>
            <h1>{balance ? formatUsd(balance.usd) : 'reading'}</h1>
            <p>
              {balance
                ? `${sol.format(balance.sol)} sol`
                : failed
                  ? 'the solana connection is busy. trying again soon.'
                  : 'one moment.'}
            </p>
          </div>
          {account.follows.length === 0 && holdings.size === 0 && !real.on ? (
            <a className="button primary large" href="#/app/traders">
              pick a trader
            </a>
          ) : (
            <button
              type="button"
              className={real.on ? 'large' : 'primary large'}
              onClick={() => real.change(!real.on)}
            >
              {real.on ? 'pause autopilot' : 'start autopilot'}
            </button>
          )}
        </div>
        <dl className="stats">
          <div>
            <dt>used today</dt>
            <dd>
              {formatUsd(used)} of {formatUsd(book.maxDayUsd)}
            </dd>
          </div>
          <div>
            <dt>coins you hold</dt>
            <dd>{holdings.size === 0 ? 'none yet' : holdings.size}</dd>
          </div>
          <div>
            <dt>finished trades</dt>
            <dd className={toneOf(total)}>
              {results.length === 0
                ? 'none yet'
                : `${total > 0 ? '+' : ''}${sol.format(total)} sol`}
            </dd>
          </div>
        </dl>
        <div className="cockpit-status">
          <span className={real.on ? 'beacon on' : 'beacon'} />
          <p role="status">
            {describeStatus(account, status)}{' '}
            {real.on
              ? 'your wallet asks you before each trade.'
              : holdings.size > 0 && 'targets do not sell while it is paused.'}
          </p>
          <button
            type="button"
            className="small-button"
            onClick={() => setOpen(true)}
          >
            wallet and limits
          </button>
        </div>
      </section>

      {balance && balance.usd < LOW_USD && (
        <p className="notice">
          there is little sol in this wallet. send some to its address from your
          wallet app or an exchange, and keep 0.01 sol for network fees.
        </p>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section>
        <h2>your real trades</h2>
        {book.trades.length === 0 ? (
          <p className="empty">
            none yet. start autopilot, or{' '}
            <a href="#/app/market">pick a coin yourself</a>.
          </p>
        ) : (
          <ul className="rows real-list" aria-live="polite">
            {tradesToShow(book, SHOWN).map((trade) => {
              const result = resultOf(trade)
              const worth = holdings.has(trade.id) ? worthOf(trade) : null
              return (
                <li key={trade.id}>
                  <div>
                    <strong>
                      {trade.side} {trade.symbol}
                    </strong>
                    <p>
                      {STATUS[trade.status]}
                      {trade.note && `: ${trade.note}`}, {formatTime(trade.at)}
                      {worth !== null &&
                        `, now worth about ${formatUsd(worth)} (${formatSignedPercent((worth / trade.usd - 1) * 100)})`}
                      {isSignature(trade.signature) && (
                        <>
                          ,{' '}
                          <a
                            href={`https://solscan.io/tx/${trade.signature}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            proof
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  <p className={`amount ${toneOf(result ?? 0) ?? ''}`}>
                    {result !== null
                      ? `${result > 0 ? '+' : ''}${sol.format(result)} sol`
                      : trade.lamports !== undefined
                        ? `${sol.format(Math.abs(trade.lamports) / LAMPORTS)} sol`
                        : trade.usd > 0
                          ? formatUsd(trade.usd)
                          : ''}
                  </p>
                  {holdings.has(trade.id) && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`sell real ${trade.symbol}`}
                      onClick={() => handle(() => sellReal(trade))}
                    >
                      sell
                    </button>
                  )}
                  {trade.status === 'unsure' &&
                    trade.signature && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handle(() => recheck(trade.id))}
                      >
                        check again
                      </button>
                    )}
                  {trade.status === 'unsure' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handle(async () =>
                          changeTrade(trade.id, {
                            status: 'failed',
                            note: 'you checked your wallet',
                          }),
                        )
                      }
                    >
                      it did not go through
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {book.trades.length > 0 && (
          <button
            type="button"
            className="small-button"
            onClick={() =>
              download('koda-real-trades.csv', realToCsv(book.trades), 'text/csv')
            }
          >
            save as a spreadsheet
          </button>
        )}
      </section>

      {account.activity.length > 0 && (
        <>
          <ActivityList items={account.activity} onBuy={handleBuySkipped} />
          <p className="fine">
            this second list is what autopilot decided, with estimates. your
            real trades are the ones above it.
          </p>
        </>
      )}

      {open && (
        <Dialog title="wallet and limits" onClose={() => setOpen(false)}>
          <WalletConnectBar />
          <RealSetup
            confirmLabel="save"
            onDone={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        </Dialog>
      )}
      {buying && (
        <BuyDialog
          mode="live"
          account={account}
          coin={buying}
          onClose={() => setBuying(null)}
        />
      )}
    </>
  )
}

export default LiveDesk
