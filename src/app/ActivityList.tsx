import { useState } from 'react'
import type { ActivityItem } from '../types/koda'
import { formatSignedUsd, formatTime, formatUsd, toneOf } from '../utils/format'
import { isSignature } from '../utils/validation'

const FILTERS = [
  { id: 'all', label: 'all' },
  { id: 'copied', label: 'bought' },
  { id: 'sold', label: 'sold' },
  { id: 'skipped', label: 'skipped' },
] as const

const SIGNS = { copied: '+', sold: '−', skipped: '×' }

function headline(item: ActivityItem): string {
  if (item.outcome === 'copied' && item.traderName === 'you') {
    return `you bought ${item.symbol}`
  }
  if (item.outcome === 'copied') {
    return `bought ${item.symbol} with ${item.traderName}`
  }
  if (item.outcome === 'sold') return `sold ${item.symbol}`
  return `skipped ${item.symbol} from ${item.traderName}`
}

/** Keeps the page short on phones. */
const FIRST = 12

interface ActivityListProps {
  items: ActivityItem[]
  /** Buy a coin that your rules skipped. */
  onBuy: (item: ActivityItem) => void
}

function ActivityList({ items, onBuy }: ActivityListProps) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const [all, setAll] = useState(false)
  const matching =
    filter === 'all' ? items : items.filter((item) => item.outcome === filter)
  const shown = all ? matching : matching.slice(0, FIRST)

  return (
    <section>
      <div className="section-head">
        <h2>what happened</h2>
        <div className="chips small" role="group" aria-label="show">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="empty">
          {items.length === 0
            ? 'waiting for the first trade. it shows up here once someone you copy makes a move.'
            : 'nothing here yet.'}
        </p>
      ) : (
        <>
          <ol className="rows activity" tabIndex={0} aria-label="what happened">
            {shown.map((item) => (
              <li key={item.id} className={`event ${item.outcome}`}>
                <span className="event-sign" aria-hidden="true">
                  {SIGNS[item.outcome]}
                </span>
                <div>
                  <strong>{headline(item)}</strong>
                  {item.reasons.map((reason) => (
                    <p key={reason.text}>{reason.text}</p>
                  ))}
                  <p className="event-foot">
                    <time dateTime={item.at}>{formatTime(item.at)}</time>
                    {isSignature(item.signature) && (
                      <a
                        href={`https://solscan.io/tx/${item.signature}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        their transaction
                      </a>
                    )}
                    {item.outcome === 'skipped' && item.coinId && (
                      <button
                        type="button"
                        className="link quiet"
                        aria-label={`open the coin: ${item.symbol}`}
                        onClick={() => onBuy(item)}
                      >
                        open the coin
                      </button>
                    )}
                  </p>
                </div>
                {item.outcome === 'copied' && (
                  <p className="amount">{formatUsd(item.amountUsd)}</p>
                )}
                {item.resultUsd !== undefined && (
                  <p className={`amount ${toneOf(item.resultUsd) ?? ''}`}>
                    {formatSignedUsd(item.resultUsd)}
                  </p>
                )}
              </li>
            ))}
          </ol>
          {matching.length > shown.length && (
            <button
              type="button"
              className="small-button"
              onClick={() => setAll(true)}
            >
              show all {matching.length}
            </button>
          )}
        </>
      )}
    </section>
  )
}

export default ActivityList
