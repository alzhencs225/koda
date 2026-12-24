import { useEffect, useState } from 'react'
import type { ActivityItem } from '../types/koda'
import { formatSignedUsd, formatUsd, toneOf } from '../utils/format'

const SHOW_MS = 4_500

/** A short note about a new trade, for when its list is not on screen. */
function Toast({ latest }: { latest: ActivityItem | undefined }) {
  // Whatever happened before this page opened is not news.
  const [seen, setSeen] = useState(latest?.id)
  const isNews =
    latest !== undefined && latest.id !== seen && latest.outcome !== 'skipped'
  const id = latest?.id

  useEffect(() => {
    if (!isNews) return
    const timer = setTimeout(() => setSeen(id), SHOW_MS)
    return () => clearTimeout(timer)
  }, [isNews, id])

  return (
    <div className="toast-area" role="status">
      {isNews && (
        <a key={latest.id} className="toast" href="#/app">
          <span>
            {latest.outcome === 'sold' ? 'sold' : 'bought'} {latest.symbol}
          </span>
          {latest.resultUsd === undefined ? (
            <b>{formatUsd(latest.amountUsd)}</b>
          ) : (
            <b className={toneOf(latest.resultUsd)}>
              {formatSignedUsd(latest.resultUsd)}
            </b>
          )}
        </a>
      )}
    </div>
  )
}

export default Toast
