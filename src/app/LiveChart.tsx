import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import CandleChart from '../components/CandleChart'
import type { PriceLine } from '../components/PriceChart'
import { fetchCandles, findPool, RANGES } from '../live/scan'
import type { Candle, RangeId } from '../live/scan'

interface LiveChartProps {
  mint: string
  /** Known when the coin came from the scanner. Looked up otherwise. */
  pool?: string
  lines?: PriceLine[]
  label: string
  /** Shown when the chart service has no answer. */
  fallback?: ReactNode
}

const REFRESH_MS = 60_000
const RETRY_MS = 15_000

interface Loaded {
  range: RangeId
  candles: Candle[] | null
}

/** The real chart of a coin, refreshed while it is open. */
function LiveChart({ mint, pool, lines, label, fallback }: LiveChartProps) {
  const [range, setRange] = useState<RangeId>('6h')
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    let gone = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      let wait = REFRESH_MS
      try {
        const market = pool ?? (await findPool(mint))
        const candles = market ? await fetchCandles(market, range) : []
        if (!gone) setLoaded({ range, candles })
      } catch {
        // Keep an older chart of the same range rather than showing nothing.
        if (gone) return
        wait = RETRY_MS
        setLoaded((current) =>
          current?.range === range && current.candles
            ? current
            : { range, candles: null },
        )
      }
      if (!gone) timer = setTimeout(load, wait)
    }
    void load()
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [mint, pool, range])

  const candles = loaded?.range === range ? loaded.candles : undefined
  return (
    <div className="live-chart">
      <div className="chips small" role="group" aria-label="chart range">
        {RANGES.map(({ id, label: text }) => (
          <button
            key={id}
            type="button"
            aria-pressed={range === id}
            onClick={() => setRange(id)}
          >
            {text}
          </button>
        ))}
      </div>
      {candles && candles.length > 1 ? (
        <CandleChart candles={candles} lines={lines} label={label} />
      ) : candles === null && fallback ? (
        fallback
      ) : (
        <p className="price-chart-empty" role="status">
          {candles === undefined
            ? 'loading the chart.'
            : candles === null
              ? 'the chart service is busy. it tries again in a few seconds.'
              : 'no trades in this time yet. try a longer range.'}
        </p>
      )}
    </div>
  )
}

export default LiveChart
