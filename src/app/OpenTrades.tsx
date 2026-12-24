import Sparkline from '../components/Sparkline'
import { saleValue, targetsOf } from '../engine/account'
import type { Account, Mode, Position, Targets } from '../types/koda'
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
  onOpen: (position: Position) => void
}

const SOL = 'So11111111111111111111111111111111111111112'

function OpenTrades({
  mode,
  account,
  positions,
  onSell,
  onOpen,
}: OpenTradesProps) {
  if (positions.length === 0) {
    return (
      <p className="empty">
        nothing open. koda buys when someone you copy makes a trade that passes
        your rules, or you can <a href="#/app/market">buy a coin yourself</a>.
      </p>
    )
  }
  return (
    <ul className="rows">
      {positions.map((position) => {
        const change = saleValue(account, position) - position.sizeUsd
        const targets = describeTargets(targetsOf(account, position))
        return (
          <li key={position.id} className="trade">
            <div>
              <button
                type="button"
                className="link"
                onClick={() => onOpen(position)}
              >
                {position.symbol}
              </button>
              <p>
                {formatUsd(position.sizeUsd)}{' '}
                {position.traderName === 'you'
                  ? 'on your own'
                  : `with ${position.traderName}`}
                {targets && <span className="targets">{targets}</span>}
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
            <Sparkline prices={account.coins[position.coinId]?.trail ?? []} />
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
  )
}

/** "+50% / -25%", or nothing without targets. */
function describeTargets({ takeProfitPct, stopLossPct }: Targets): string {
  return [
    takeProfitPct > 0 && `+${takeProfitPct}%`,
    stopLossPct > 0 && `-${stopLossPct}%`,
  ]
    .filter(Boolean)
    .join(' / ')
}

export default OpenTrades
