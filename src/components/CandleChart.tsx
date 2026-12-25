import { useState } from 'react'
import type { PointerEvent } from 'react'
import type { Candle } from '../live/scan'
import {
  formatCompactUsd,
  formatPrice,
  formatSignedPercent,
  formatTime,
} from '../utils/format'
import type { PriceLine } from './PriceChart'

interface CandleChartProps {
  candles: Candle[]
  lines?: PriceLine[]
  label: string
}

/** Real price bars with the traded volume below. Green went up, red down. */
function CandleChart({ candles, lines = [], label }: CandleChartProps) {
  const [hovered, setHovered] = useState<number | null>(null)

  const seenLow = Math.min(...candles.map((candle) => candle.low))
  const seenHigh = Math.max(...candles.map((candle) => candle.high))
  // A far away target would flatten the chart, so only near ones are drawn.
  const room = (seenHigh - seenLow || seenHigh * 0.02) * 0.6
  const shown = lines.filter(
    ({ priceUsd }) => priceUsd >= seenLow - room && priceUsd <= seenHigh + room,
  )
  const all = [seenLow, seenHigh, ...shown.map((line) => line.priceUsd)]
  const low = Math.min(...all)
  const range = Math.max(...all) - low || seenHigh * 0.02 || 1
  const most = Math.max(...candles.map((candle) => candle.volumeUsd)) || 1

  const slot = 100 / candles.length
  const x = (index: number) => (index + 0.5) * slot
  const y = (price: number) => 76 - ((price - low) / range) * 70
  const picked =
    candles[Math.min(hovered ?? candles.length - 1, candles.length - 1)]

  function handleMove(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(
      ((event.clientX - box.left) / box.width) * candles.length,
    )
    setHovered(Math.min(candles.length - 1, Math.max(0, index)))
  }

  return (
    <>
      <p className="candle-info">
        <b>{formatPrice(picked.close)}</b>
        <span className={picked.close >= picked.open ? 'gain' : 'loss'}>
          {formatSignedPercent((picked.close / picked.open - 1) * 100)}
        </span>
        <span>{formatCompactUsd(picked.volumeUsd)} traded</span>
        <span>{formatTime(new Date(picked.at * 1000).toISOString())}</span>
      </p>
      <figure
        className="price-chart candles"
        onPointerMove={handleMove}
        onPointerDown={handleMove}
        onPointerLeave={() => setHovered(null)}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${label}, from ${formatPrice(candles[0].open)} to ${formatPrice(candles[candles.length - 1].close)}`}
        >
          {candles.map((candle, index) => {
            const up = candle.close >= candle.open
            const top = y(Math.max(candle.open, candle.close))
            const bottom = y(Math.min(candle.open, candle.close))
            const tall = (candle.volumeUsd / most) * 16
            return (
              <g key={candle.at} className={up ? 'up' : 'down'}>
                <line
                  x1={x(index)}
                  x2={x(index)}
                  y1={y(candle.high)}
                  y2={y(candle.low)}
                />
                <rect
                  x={x(index) - slot * 0.35}
                  y={top}
                  width={slot * 0.7}
                  height={Math.max(0.6, bottom - top)}
                />
                <rect
                  className="volume"
                  x={x(index) - slot * 0.35}
                  y={100 - tall}
                  width={slot * 0.7}
                  height={tall}
                />
              </g>
            )
          })}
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
        {hovered !== null && (
          <span
            className="chart-hair"
            style={{ left: `${x(Math.min(hovered, candles.length - 1))}%` }}
          />
        )}
      </figure>
    </>
  )
}

export default CandleChart
