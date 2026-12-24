import { useState } from 'react'
import { COPY_GAP } from '../engine/account'
import { formatSignedPercent, formatUsd } from '../utils/format'

/** A made-up coin that dips, then climbs. 1 is the price at the start. */
const PRICES = [
  1, 0.97, 0.92, 0.86, 0.83, 0.89, 0.97, 1.06, 1.13, 1.09, 1.21, 1.34, 1.29,
  1.42, 1.55, 1.49, 1.63, 1.76, 1.7, 1.84, 1.97, 1.9, 2.05, 2.19, 2.12, 2.27,
  2.4, 2.33, 2.48,
]
const SPENT_USD = 50

/** What you would be up or down, with both copy costs counted. */
const changeAt = (price: number) =>
  ((price * (1 - COPY_GAP)) / (1 + COPY_GAP) - 1) * 100

const x = (index: number) => (index / (PRICES.length - 1)) * 100
const y = (price: number) => 92 - ((price - 0.2) / 2.4) * 84
const toPoints = (prices: number[]) =>
  prices
    .map((price, i) => `${x(i).toFixed(2)},${y(price).toFixed(2)}`)
    .join(' ')

/** Drag two targets and see where the same trade would have ended. */
function TargetDemo() {
  const [profit, setProfit] = useState(100)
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
            max="140"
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
              ? 'your target was reached, so koda sold and locked it in.'
              : 'sold at your stop. give it more room and watch it climb.'}
        </p>
      </div>
      <div>
        <h2 className="rise">pick your exit before you need it.</h2>
        <p className="lead rise">
          choose the gain you want and where to step out. koda sells the moment
          the price gets there, so a win is locked in while you do something
          else.
        </p>
        <p className="fine">
          an example price, with copy costs included.
        </p>
      </div>
    </section>
  )
}

export default TargetDemo
