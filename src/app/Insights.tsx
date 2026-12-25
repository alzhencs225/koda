import { openPositions, resultOf, saleValue } from '../engine/account'
import type { Account } from '../types/koda'
import { formatSignedUsd, toneOf } from '../utils/format'

interface Row {
  label: string
  value: number
}

interface Finished {
  symbol: string
  traderName: string
  result: number
}

function addUp(rows: Row[]): Row[] {
  const totals = new Map<string, number>()
  for (const { label, value } of rows) {
    totals.set(label, (totals.get(label) ?? 0) + value)
  }
  return [...totals]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
}

function resultsByTrader(account: Account): Row[] {
  const open = openPositions(account)
  return addUp(
    account.positions.map((position) => ({
      label: position.traderName,
      value: open.includes(position)
        ? saleValue(account, position) - position.sizeUsd
        : (resultOf(position) ?? 0),
    })),
  )
}

/** Every finished trade, best result first. */
function finishedTrades(account: Account): Finished[] {
  return account.positions
    .flatMap((position) => {
      const result = resultOf(position)
      if (result === null) return []
      const { symbol, traderName } = position
      return [{ symbol, traderName, result }]
    })
    .sort((a, b) => b.result - a.result)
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
      {rows.map(({ label, value }) => (
        <li key={label}>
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

function TradeLine({ label, trade }: { label: string; trade: Finished }) {
  return (
    <li>
      <span>{label}</span>
      <strong>{trade.symbol}</strong>
      <span>with {trade.traderName}</span>
      <b className={toneOf(trade.result)}>{formatSignedUsd(trade.result)}</b>
    </li>
  )
}

function Insights({ account }: { account: Account }) {
  const results = resultsByTrader(account)
  const skips = skipReasons(account)
  const finished = finishedTrades(account)
  const best = finished[0]
  const worst = finished[finished.length - 1]

  return (
    <div className="split">
      <section className="panel">
        <h2>who is helping</h2>
        <p className="fine">gains and losses by trader, open trades included</p>
        {results.length === 0 ? (
          <p className="empty">shows up after your first trade.</p>
        ) : (
          <ResultBars rows={results} />
        )}
      </section>
      <section className="panel">
        <h2>what your rules caught</h2>
        <p className="fine">
          why recent buys were skipped. one buy can have several reasons
        </p>
        {skips.length === 0 ? (
          <p className="empty">nothing skipped yet.</p>
        ) : (
          <CountBars rows={skips} />
        )}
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
