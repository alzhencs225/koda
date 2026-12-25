import { formatSignedPercent, formatUsd } from '../utils/format'
import chartData from './charts.json'
import data from './trades.json'
import WinChart from './WinChart'

// Real finished trades, found by scripts/collect-trades.mjs. Their prices come
// from scripts/collect-charts.mjs.

const charts: Record<string, number[][]> = chartData

type Trade = (typeof data.sample)[number]

const changeOf = (trade: Trade) =>
  (trade.returnedUsd / trade.paidUsd - 1) * 100

const usd = (value: number) => formatUsd(value).replace('.00', '')

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(iso))
    .toLowerCase()

function heldFor(minutes: number): string {
  if (minutes < 1) return 'under a minute'
  if (minutes < 120) return `${minutes} min`
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} hours`
  return `${Math.round(minutes / 60 / 24)} days`
}

const winners: Trade[] = data.winners
  .slice(0, 6)
  .filter((trade) => charts[trade.sell])

// Every winning trade we have on file, biggest first.
const wins: Trade[] = [...data.winners, ...data.sample]
  .filter((trade) => changeOf(trade) > 0)
  .sort((a, b) => changeOf(b) - changeOf(a))

function Ticker() {
  const items = wins.map((trade) => (
    <li key={trade.sell}>
      <strong>{trade.symbol}</strong>
      <span className="gain">{formatSignedPercent(changeOf(trade))}</span>
    </li>
  ))
  return (
    <div className="ticker">
      <ul>{items}</ul>
      {/* A second copy makes the loop seamless. */}
      <ul aria-hidden="true">{items}</ul>
    </div>
  )
}

/** Six big wins, each with a link to its transactions. */
function RealTrades() {
  return (
    <section id="trades" className="band trades-band">
      <h2 className="rise">you could have been in these.</h2>
      <p className="lead rise">
        six big wins by real solana wallets. copy the right wallet and koda
        buys when it buys. check every one on solscan.
      </p>
      <ul className="winners">
        {winners.map((trade, index) => (
          <li key={trade.sell} className="rise">
            <p>{trade.symbol}</p>
            <WinChart
              symbol={trade.symbol}
              points={charts[trade.sell]}
              paidUsd={trade.paidUsd}
              returnedUsd={trade.returnedUsd}
              delayMs={250 + (index % 3) * 350}
            />
            <p>
              {usd(trade.paidUsd)} became {usd(trade.returnedUsd)} in{' '}
              {heldFor(trade.heldMinutes)}
            </p>
            <p className="proof">
              {day(trade.soldAt)}
              <a
                href={`https://solscan.io/tx/${trade.buy}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`first buy of ${trade.symbol} on solscan`}
              >
                first buy
              </a>
              <a
                href={`https://solscan.io/tx/${trade.sell}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`last sell of ${trade.symbol} on solscan`}
              >
                last sell
              </a>
            </p>
          </li>
        ))}
      </ul>
      <p className="winners-note">
        each line is the real price of the coin while the wallet held it, from
        geckoterminal. the number is what the wallet made. it can differ from the
        line, because most of them bought and sold in several parts.
      </p>
      <p className="sample-note rise">recent wins</p>
      <Ticker />
    </section>
  )
}

export default RealTrades
