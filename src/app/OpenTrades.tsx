import { saleValue } from '../engine/account'
import type { Account, Mode, Position } from '../types/koda'
import {
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
  toneOf,
} from '../utils/format'

interface OpenTradesProps {
  mode: Mode
  account: Account
  positions: Position[]
  onSell: (positions: Position[]) => void
  onSellAll: () => void
}

const SOL = 'So11111111111111111111111111111111111111112'

function Sparkline({ prices }: { prices: number[] }) {
  if (prices.length < 2) return <span className="spark" />
  const low = Math.min(...prices)
  const range = Math.max(...prices) - low || 1
  const points = prices
    .map((price, index) => {
      const x = (index / (prices.length - 1)) * 100
      return `${x.toFixed(1)},${(28 - ((price - low) / range) * 24).toFixed(1)}`
    })
    .join(' ')
  return (
    <svg
      className="spark"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline points={points} />
    </svg>
  )
}

function OpenTrades({
  mode,
  account,
  positions,
  onSell,
  onSellAll,
}: OpenTradesProps) {
  return (
    <section>
      <div className="section-head">
        <h2>open trades</h2>
        {positions.length > 1 && (
          <button type="button" className="small-button" onClick={onSellAll}>
            sell all {positions.length}
          </button>
        )}
      </div>
      {positions.length === 0 ? (
        <p className="empty">
          nothing open. koda buys when someone you copy makes a trade that
          passes your rules.
        </p>
      ) : (
        <ul className="rows">
          {positions.map((position) => {
            const change = saleValue(account, position) - position.sizeUsd
            return (
              <li key={position.id} className="trade">
                <div>
                  <strong>{position.symbol}</strong>
                  <p>
                    {formatUsd(position.sizeUsd)} with {position.traderName}
                  </p>
                  {mode === 'live' && (
                    <p className="trade-links">
                      <a
                        href={`https://dexscreener.com/solana/${position.coinId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        chart
                      </a>
                      <a
                        href={`https://jup.ag/swap?sell=${SOL}&buy=${position.coinId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        buy for real on jupiter
                      </a>
                    </p>
                  )}
                </div>
                <Sparkline
                  prices={account.coins[position.coinId]?.trail ?? []}
                />
                <p className={`amount ${toneOf(change) ?? ''}`}>
                  {formatSignedUsd(change)}
                  <span>
                    {formatSignedPercent((change / position.sizeUsd) * 100)}
                  </span>
                </p>
                <button
                  type="button"
                  aria-label={`sell ${position.symbol} now`}
                  onClick={() => onSell([position])}
                >
                  sell
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default OpenTrades
