import { formatPrice } from '../utils/format'

export interface PriceLine {
  priceUsd: number
  label: string
  kind: 'entry' | 'profit' | 'stop'
}

interface PriceChartProps {
  prices: number[]
  lines?: PriceLine[]
  label: string
}

/** Recent prices, with a line for each price that matters to a trade. */
function PriceChart({ prices, lines = [], label }: PriceChartProps) {
  if (prices.length < 2) {
    return (
      <p className="price-chart-empty">
        the chart needs two prices. it draws itself while autopilot is on.
      </p>
    )
  }

  const seenLow = Math.min(...prices)
  const seenHigh = Math.max(...prices)
  // A far away target would flatten the chart, so only near ones are drawn.
  const room = (seenHigh - seenLow || seenHigh * 0.02) * 1.5
  const shown = lines.filter(
    ({ priceUsd }) => priceUsd >= seenLow - room && priceUsd <= seenHigh + room,
  )
  const all = [...prices, ...shown.map((line) => line.priceUsd)]
  const low = Math.min(...all)
  const range = Math.max(...all) - low || 1
  const y = (price: number) => 88 - ((price - low) / range) * 76
  const points = prices
    .map((price, index) => {
      const x = (index / (prices.length - 1)) * 100
      return `${x.toFixed(2)},${y(price).toFixed(2)}`
    })
    .join(' ')
  const last = prices[prices.length - 1]

  return (
    <figure className="price-chart">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label}, now ${formatPrice(last)}`}
      >
        <polygon points={`0,100 ${points} 100,100`} />
        <polyline points={points} />
        {shown.map(({ kind, priceUsd }) => (
          <line
            key={kind}
            className={kind}
            x1="0"
            x2="100"
            y1={y(priceUsd)}
            y2={y(priceUsd)}
          />
        ))}
      </svg>
      {shown.map((line) => (
        <span
          key={line.label}
          className={`price-tag ${line.kind}`}
          style={{ top: `${y(line.priceUsd)}%` }}
        >
          {line.label}
        </span>
      ))}
      <span
        className="chart-dot"
        style={{ left: '100%', top: `${y(last)}%` }}
      />
    </figure>
  )
}

export default PriceChart
