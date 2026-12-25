import { formatUsd } from '../utils/format'
import chartData from './charts.json'
import data from './trades.json'
import WinChart from './WinChart'

// Real finished trades, found by scripts/collect-trades.mjs. Their prices come
// from scripts/collect-charts.mjs.

const charts: Record<string, number[][]> = chartData

type Trade = (typeof data.sample)[number]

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

/** Six of the biggest wins on file, and the page says that they were picked. */
function RealTrades() {
  return (
    <section id="trades" className="band trades-band">
      <div className="band-head">
      <h2>six real trades, replayed</h2>
      <p className="lead">
        real wallets, real prices, and a link to each transaction. koda picked
        these because they went up a lot. most trades do not, and old results do
        not predict new ones.
      </p>
      </div>
      <ul className="winners">
        {winners.map((trade, index) => (
          <li key={trade.sell}>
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
      <p className="fine under">
        each line is the real price of the coin while the wallet held it, from
        geckoterminal. the number is what the wallet made. it can differ from the
        line, because most of them bought and sold in several parts.
      </p>
    </section>
  )
}

export default RealTrades
