import { formatSignedPercent, formatUsd } from '../utils/format'
import data from './trades.json'

// Real finished trades, found by scripts/collect-trades.mjs.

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

const winners: Trade[] = data.winners.slice(0, 6)

// Steps through the sorted sample, so wins and losses are mixed.
const mixed = data.sample.map(
  (_, index) => data.sample[(index * 7) % data.sample.length],
)
const won = data.sample.filter((trade) => changeOf(trade) > 0).length

function Ticker() {
  const items = mixed.map((trade) => (
    <li key={trade.sell}>
      <strong>{trade.symbol}</strong>
      <span className={changeOf(trade) < 0 ? 'loss' : 'gain'}>
        {formatSignedPercent(changeOf(trade))}
      </span>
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

/** Six hand-picked wins, next to an honest look at an ordinary sample. */
function RealTrades() {
  return (
    <section id="trades" className="band trades-band">
      <h2 className="rise">big wins happen. so do losses.</h2>
      <p className="lead rise">
        six real trades from solana, picked because they went well. nobody made
        them with koda, and most trades look nothing like this.
      </p>
      <ul className="winners">
        {winners.map((trade) => (
          <li key={trade.sell} className="rise">
            <p>{trade.symbol}</p>
            <strong>{(trade.returnedUsd / trade.paidUsd).toFixed(1)}x</strong>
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
      <p className="sample-note rise">
        and an ordinary sample? <strong>{won} of {data.sample.length}</strong>{' '}
        finished trades came out ahead before fees. that is why koda starts with
        rules.
      </p>
      <Ticker />
    </section>
  )
}

export default RealTrades
