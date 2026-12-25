import { useState } from 'react'
import type { PointerEvent } from 'react'
import type { ValuePoint } from '../types/koda'
import { formatSignedUsd, formatTime, formatUsd } from '../utils/format'

interface ValueChartProps {
  points: ValuePoint[]
  start: number
}

/** Total value over time. The dashed line marks where you started. */
function ValueChart({ points, start }: ValueChartProps) {
  const [hovered, setHovered] = useState<number | null>(null)

  if (points.length < 2) {
    return <p className="chart-empty">your chart draws itself from here.</p>
  }

  // Always show at least 2% around the start, so small moves look small.
  const values = points.map((point) => point.valueUsd)
  const low = Math.min(start * 0.98, ...values)
  const high = Math.max(start * 1.02, ...values)
  const x = (index: number) => (index / (points.length - 1)) * 100
  const y = (value: number) => 94 - ((value - low) / (high - low)) * 70
  const line = values
    .map((value, index) => `${x(index).toFixed(2)},${y(value).toFixed(2)}`)
    .join(' ')

  function handleMove(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    const index = Math.round(ratio * (points.length - 1))
    setHovered(Math.min(points.length - 1, Math.max(0, index)))
  }

  // The label goes on the side of the dashed line where the value was not.
  const early = values.slice(0, Math.ceil(values.length / 4))
  const fell = early.reduce((sum, value) => sum + value - start, 0) < 0

  const last = points.length - 1
  // The history can shrink after a reset, so check the index still exists.
  const picked = hovered !== null && hovered <= last ? hovered : null
  const marked = picked ?? last

  return (
    <figure
      className="chart"
      onPointerMove={handleMove}
      onPointerDown={handleMove}
      onPointerLeave={() => setHovered(null)}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="img"
        aria-label={`total value over time, from ${formatUsd(values[0])} to ${formatUsd(values[last])}`}
      >
        <polygon points={`0,100 ${line} 100,100`} />
        <line x1="0" x2="100" y1={y(start)} y2={y(start)} />
        <polyline points={line} />
      </svg>
      <span
        className={fell ? 'chart-start above' : 'chart-start'}
        style={{ top: `${y(start)}%` }}
      >
        started at {formatUsd(start)}
      </span>
      {picked !== null && (
        <span className="chart-hair" style={{ left: `${x(picked)}%` }} />
      )}
      <span
        className={picked === null ? 'chart-dot pulse' : 'chart-dot'}
        style={{ left: `${x(marked)}%`, top: `${y(values[marked])}%` }}
      />
      {picked !== null && (
        <figcaption
          className="chart-tip"
          style={{ left: `clamp(84px, ${x(picked)}%, calc(100% - 84px))` }}
        >
          <strong>{formatUsd(values[picked])}</strong>
          <span>{formatSignedUsd(values[picked] - start)}</span>
          <span>{formatTime(points[picked].at)}</span>
        </figcaption>
      )}
    </figure>
  )
}

export default ValueChart
