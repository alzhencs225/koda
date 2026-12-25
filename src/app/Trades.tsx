import { useState } from 'react'
import { saleValue } from '../engine/account'
import type { Account, Position } from '../types/koda'
import { formatSignedUsd, toneOf } from '../utils/format'
import { finishedOf } from './finished'
import FinishedTrades from './FinishedTrades'
import OpenTrades from './OpenTrades'
import TradeDialog from './TradeDialog'

interface TradesProps {
  account: Account
  /** The open ones. */
  positions: Position[]
  onSell: (positions: Position[]) => void
  onSellAll: () => void
}

/** Switches between open and finished trades. */
function Trades({ account, positions, onSell, onSellAll }: TradesProps) {
  const [view, setView] = useState<'open' | 'finished'>('open')
  const [openedId, setOpenedId] = useState<string | null>(null)

  const finished = finishedOf(account.positions)
  const opened = account.positions.find((item) => item.id === openedId)
  const change = positions.reduce(
    (sum, item) => sum + saleValue(account, item) - item.sizeUsd,
    0,
  )

  return (
    <section>
      <div className="section-head">
        <h2>your trades</h2>
        <div className="chips small" role="group" aria-label="show trades">
          <button
            type="button"
            aria-pressed={view === 'open'}
            onClick={() => setView('open')}
          >
            open {positions.length}
          </button>
          <button
            type="button"
            aria-pressed={view === 'finished'}
            onClick={() => setView('finished')}
          >
            finished {finished.length}
          </button>
        </div>
      </div>

      {view === 'finished' ? (
        <FinishedTrades
          positions={finished}
          onOpen={(position) => setOpenedId(position.id)}
        />
      ) : (
        <>
          <OpenTrades
            account={account}
            positions={positions}
            onSell={onSell}
            onOpen={(position) => setOpenedId(position.id)}
          />
          {positions.length > 1 && (
            <div className="trades-foot">
              <p>
                all open trades{' '}
                <b className={toneOf(change)}>{formatSignedUsd(change)}</b>
              </p>
              <button
                type="button"
                className="small-button"
                onClick={onSellAll}
              >
                sell all {positions.length}
              </button>
            </div>
          )}
        </>
      )}

      {opened && (
        <TradeDialog
          account={account}
          position={opened}
          onClose={() => setOpenedId(null)}
        />
      )}
    </section>
  )
}

export default Trades
