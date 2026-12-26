import { finishedTrades, resultWith } from '../engine/account'
import type { FinishedTrade } from '../engine/account'
import SkipCheck from './SkipCheck'
import type { Account } from '../types/koda'
import { formatSignedUsd, toneOf } from '../utils/format'

interface Row {
  id: string
  label: string
  value: number
}

function addUp(rows: Omit<Row, 'id'>[]): Row[] {
  const totals = new Map<string, number>()
  for (const { label, value } of rows) {
    totals.set(label, (totals.get(label) ?? 0) + value)
  }
  return [...totals]
    .map(([label, value]) => ({ id: label, label, value }))
    .sort((a, b) => b.value - a.value)
}

function resultsByTrader(account: Account): Row[] {
  // By wallet and not by name, because you can give a trader a new name.
  const names = new Map<string, string>()
  for (const { followId, traderName } of account.positions) {
    if (!names.has(followId)) names.set(followId, traderName)
  }
  for (const { id, name } of account.follows) {
    if (names.has(id)) names.set(id, name)
  }
  return [...names]
    .map(([id, label]) => ({ id, label, value: resultWith(account, id) }))
    .sort((a, b) => b.value - a.value)
}

function skipReasons(account: Account): Row[] {
  return addUp(
    account.activity
      .filter((item) => item.outcome === 'skipped')
      .flatMap((item) => item.reasons)
      .map((reason) => ({ label: reason.topic, value: 1 })),
  ).slice(0, 5)
}

/** Gains grow right from the middle line and losses grow left. */
function ResultBars({ rows }: { rows: Row[] }) {
  const largest = Math.max(1, ...rows.map((row) => Math.abs(row.value)))
  return (
    <ul className="bars results">
      {rows.map(({ id, label, value }) => (
        <li key={id}>
          <span>{label}</span>
          <span className="bar-track" aria-hidden="true">
            <i
              className={value < 0 ? 'down' : 'up'}
              style={{ width: `${(Math.abs(value) / largest) * 50}%` }}
            />
          </span>
          <b>{formatSignedUsd(value)}</b>
        </li>
      ))}
    </ul>
  )
}

function CountBars({ rows }: { rows: Row[] }) {
  const largest = Math.max(1, ...rows.map((row) => row.value))
  return (
    <ul className="bars">
      {rows.map(({ label, value }) => (
        <li key={label}>
          <span>{label}</span>
          <span className="bar-track" aria-hidden="true">
            <i style={{ width: `${(value / largest) * 100}%` }} />
          </span>
          <b>{value}</b>
        </li>
      ))}
    </ul>
  )
}

function TradeLine({ label, trade }: { label: string; trade: FinishedTrade }) {
  return (
    <li>
      <span>{label}</span>
      <strong>{trade.symbol}</strong>
      <span>
        {trade.traderName === 'you' ? 'on your own' : `with ${trade.traderName}`}
      </span>
      <b className={toneOf(trade.resultUsd)}>
        {formatSignedUsd(trade.resultUsd)}
      </b>
    </li>
  )
}

function Insights({ account }: { account: Account }) {
  const results = resultsByTrader(account)
  const skips = skipReasons(account)
  const finished = finishedTrades(account.positions).sort(
    (a, b) => b.resultUsd - a.resultUsd,
  )
  const best = finished[0]
  const worst = finished[finished.length - 1]

  return (
    <div className="split">
      <section className="panel">
        <h2>results by trader</h2>
        <p className="fine">gains and losses, open trades included</p>
        {results.length === 0 ? (
          <p className="empty">shows up after your first trade.</p>
        ) : (
          <ResultBars rows={results} />
        )}
      </section>
      <section className="panel">
        <h2>why buys were skipped</h2>
        <p className="fine">
          one buy can have several reasons
        </p>
        {skips.length === 0 ? (
          <p className="empty">nothing skipped yet.</p>
        ) : (
          <CountBars rows={skips} />
        )}
        <SkipCheck activity={account.activity} />
      </section>
      <section className="panel wide">
        <h2>best and worst</h2>
        {finished.length < 2 ? (
          <p className="empty">shows up after two finished trades.</p>
        ) : (
          <ul className="highlights">
            <TradeLine label="best" trade={best} />
            <TradeLine label="worst" trade={worst} />
          </ul>
        )}
      </section>
    </div>
  )
}

export default Insights
