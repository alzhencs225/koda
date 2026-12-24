import { useState } from 'react'
import { COPY_GAP } from '../engine/account'
import { formatSignedPercent, formatUsd } from '../utils/format'

/** A made-up coin that dips, runs and crashes. 1 is the price at the start. */
const PRICES = [
  1, 0.96, 0.91, 0.85, 0.8, 0.87, 0.95, 1.06, 1.13, 1.08, 1.21, 1.35, 1.3, 1.46,
  1.61, 1.55, 1.71, 1.86, 1.97, 1.82, 1.6, 1.41, 1.18, 0.96, 0.79, 0.62, 0.5,
  0.43, 0.39,
]
const SPENT_USD = 50

/** What you would be up or down, with both copy costs counted. */
const changeAt = (price: number) =>
  ((price * (1 - COPY_GAP)) / (1 + COPY_GAP) - 1) * 100

const x = (index: number) => (index / (PRICES.length - 1)) * 100
const y = (price: number) => 92 - ((price - 0.2) / 2) * 84
const toPoints = (prices: number[]) =>
  prices
    .map((price, i) => `${x(i).toFixed(2)},${y(price).toFixed(2)}`)
    .join(' ')

/** Drag two targets and see where the same trade would have ended. */
function TargetDemo() {
  const [profit, setProfit] = useState(60)
  const [loss, setLoss] = useState(30)

  const hit = PRICES.findIndex((price) => {
    const change = changeAt(price)
    return change >= profit || change <= -loss
  })
  const end = hit === -1 ? PRICES.length - 1 : hit
  const change = changeAt(PRICES[end])
  const won = change > 0
  const priceFor = (percent: number) =>
    ((1 + percent / 100) * (1 + COPY_GAP)) / (1 - COPY_GAP)

  return (
    <section className="band target-band">
      <div className="target-demo">
        <div className="target-plot">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            role="img"
            aria-label={`the trade ends at ${formatSignedPercent(change)}`}
          >
            <polyline className="later" points={toPoints(PRICES)} />
            <polyline points={toPoints(PRICES.slice(0, end + 1))} />
            <line
              className="up"
              x1="0"
              x2="100"
              y1={y(priceFor(profit))}
              y2={y(priceFor(profit))}
            />
            <line
              className="down"
              x1="0"
              x2="100"
              y1={y(priceFor(-loss))}
              y2={y(priceFor(-loss))}
            />
          </svg>
          <span
            className={won ? 'target-dot won' : 'target-dot'}
            style={{ left: `${x(end)}%`, top: `${y(PRICES[end])}%` }}
          />
        </div>
        <label>
          <span>
            take profit <b className="gain">+{profit}%</b>
          </span>
          <input
            type="range"
            min="10"
            max="110"
            step="5"
            value={profit}
            onChange={(event) => setProfit(Number(event.target.value))}
          />
        </label>
        <label>
          <span>
            stop loss <b className="loss">-{loss}%</b>
          </span>
          <input
            type="range"
            min="10"
            max="75"
            step="5"
            value={loss}
            onChange={(event) => setLoss(Number(event.target.value))}
          />
        </label>
        <p className="target-result" role="status">
          <strong>
            {formatUsd(SPENT_USD)} becomes{' '}
            {formatUsd(SPENT_USD * (1 + change / 100))}
          </strong>
          {hit === -1
            ? 'neither number was reached, so you still hold it.'
            : won
              ? 'sold on the way up, before the crash.'
              : 'sold at your stop, so the loss ended there.'}
        </p>
      </div>
      <div>
        <h2 className="rise">pick your exit before you need it.</h2>
        <p className="lead rise">
          set the gain you want and the loss you can live with. koda sells when
          the price gets there. drag both and watch the same trade end
          differently.
        </p>
        <p className="fine">
          a made-up price with copy costs included. a real price can jump past
          your stop.
        </p>
      </div>
    </section>
  )
}

export default TargetDemo
