import { useState } from 'react'
import { realHoldings, spentToday } from '../engine/realPlan'
import type { RealTrade } from '../engine/realPlan'
import { LAMPORTS } from '../live/realTrade'
import { recheck, sellReal } from '../live/runReal'
import { addressOf, canTrade, useConnection } from '../live/wallet'
import { changeTrade, useBook } from '../state/realBook'
import { formatTime, formatUsd, toneOf } from '../utils/format'
import RealSetup from './RealSetup'
import type { RealAutopilot } from './useRealAutopilot'

const SHOWN = 8
const sol = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 })

const STATUS: Record<RealTrade['status'], string> = {
  asking: 'look at your wallet',
  sent: 'on its way',
  done: 'done',
  failed: 'did not go through',
  declined: 'not sent',
  unsure: 'not sure',
}

/** Real money: the switch, what you hold and every real trade so far. */
function RealDesk({
  real,
  autopilot,
  checkedAt,
}: {
  real: RealAutopilot
  /** Whether the paper autopilot, which makes the choices, is running. */
  autopilot: boolean
  /** When autopilot last looked. Used to count the last 24 hours. */
  checkedAt: string | null
}) {
  const book = useBook()
  const connection = useConnection()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ready = book.agreed && canTrade(connection)
  const holdings = new Set(realHoldings(book).map((trade) => trade.id))
  const used = spentToday(book, checkedAt ?? book.trades[0]?.at ?? '')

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

  /** What a finished sale made, in SOL, all fees counted. */
  function resultOf(trade: RealTrade): number | null {
    const buy = book.trades.find((item) => item.id === trade.buyId)
    if (trade.lamports === undefined || buy?.lamports === undefined) return null
    return (trade.lamports + buy.lamports) / LAMPORTS
  }

  return (
    <section className="real-desk" aria-label="real money">
      <div className="real-head">
        <div>
          <h2>
            real money <span className="paper-tag">{real.on ? 'on' : 'off'}</span>
          </h2>
          <p>
            {real.on
              ? `following your paper trades. up to ${formatUsd(book.maxTradeUsd)} each, ${formatUsd(used)} of ${formatUsd(book.maxDayUsd)} used today. your wallet asks each time.`
              : !book.agreed
                ? 'let koda prepare real trades for you. you approve each one in your own wallet.'
                : ready
                  ? 'your wallet is ready. switch it on to follow your paper trades with real ones.'
                  : addressOf(connection)
                    ? 'this wallet cannot send trades. try another one.'
                    : 'connect your wallet to continue.'}
          </p>
          {real.on && !autopilot && (
            <p className="error">autopilot is paused, so there is nothing to follow.</p>
          )}
        </div>
        <div className="real-buttons">
          <button type="button" onClick={() => setOpen(true)}>
            {book.agreed ? 'wallet and limits' : 'set up'}
          </button>
          {(ready || real.on) && (
            <button
              type="button"
              className={real.on ? undefined : 'primary'}
              onClick={() => real.change(!real.on)}
            >
              {real.on ? 'switch off' : 'switch on'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {book.trades.length > 0 && (
        <ul className="rows real-list" aria-live="polite">
          {book.trades.slice(0, SHOWN).map((trade) => {
            const result = resultOf(trade)
            return (
              <li key={trade.id}>
                <div>
                  <strong>
                    {trade.side} {trade.symbol}
                  </strong>
                  <p>
                    {STATUS[trade.status]}
                    {trade.note && `: ${trade.note}`}, {formatTime(trade.at)}
                    {trade.signature && (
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
                  (trade.signature ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handle(() => recheck(trade.id))}
                    >
                      check again
                    </button>
                  ) : (
                    <button
                      type="button"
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
                  ))}
              </li>
            )
          })}
        </ul>
      )}

      {open && <RealSetup onClose={() => setOpen(false)} />}
    </section>
  )
}

export default RealDesk
