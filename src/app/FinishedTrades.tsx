import { useState } from 'react'
import { resultOf } from '../engine/account'
import type { Position } from '../types/koda'
import {
  formatPrice,
  formatSignedPercent,
  formatSignedUsd,
  formatSpan,
  formatUsd,
  toneOf,
} from '../utils/format'
import { download } from '../utils/download'
import { toCsv } from './finished'
import { saveTradePicture } from './tradePicture'

const FIRST = 12

interface FinishedTradesProps {
  positions: Position[]
  /** Left out where a dialog is already open. */
  onOpen?: (position: Position) => void
}

function FinishedTrades({ positions, onOpen }: FinishedTradesProps) {
  const [all, setAll] = useState(false)
  if (positions.length === 0) {
    return <p className="empty">nothing finished yet.</p>
  }
  return (
    <>
      <ul className="rows activity" tabIndex={0} aria-label="finished trades">
        {(all ? positions : positions.slice(0, FIRST)).map((position) => {
          const { sizeUsd, openedAt, closedAt } = position
          const result = resultOf(position) ?? 0
          return (
            <li key={position.id} className="trade">
              <div>
                {onOpen ? (
                  <button
                    type="button"
                    className="link"
                    onClick={() => onOpen(position)}
                  >
                    {position.symbol}
                  </button>
                ) : (
                  <strong>{position.symbol}</strong>
                )}
                <p>
                  {formatUsd(sizeUsd)}{' '}
                  {position.traderName === 'you'
                    ? 'on your own'
                    : `with ${position.traderName}`}
                  , held {formatSpan(openedAt, closedAt ?? openedAt)}
                </p>
                <p>
                  {formatPrice(position.entryPriceUsd)} to{' '}
                  {formatPrice(position.exitPriceUsd ?? 0)}
                </p>
                {position.note && <p className="trade-note">{position.note}</p>}
                <button
                  type="button"
                  className="link quiet"
                  aria-label={`save a picture of ${position.symbol}`}
                  onClick={() => void saveTradePicture(position).catch(() => {})}
                >
                  save a picture
                </button>
              </div>
              <p className={`amount ${toneOf(result) ?? ''}`}>
                {formatSignedUsd(result)}
                <span>{formatSignedPercent((result / sizeUsd) * 100)}</span>
              </p>
            </li>
          )
        })}
      </ul>
      <div className="list-foot">
        {!all && positions.length > FIRST && (
          <button
            type="button"
            className="small-button"
            onClick={() => setAll(true)}
          >
            show all {positions.length}
          </button>
        )}
        <button
          type="button"
          className="small-button"
          onClick={() =>
            download('koda-trades.csv', toCsv(positions), 'text/csv')
          }
        >
          save as a spreadsheet
        </button>
      </div>
    </>
  )
}

export default FinishedTrades
