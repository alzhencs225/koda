import { useEffect, useState } from 'react'
import { peekWallet, usualBuyUsd } from '../live/peekWallet'
import type { WalletPeek } from '../live/peekWallet'
import { getState } from '../state/store'
import { formatSpan, formatUsd } from '../utils/format'
import WalletReport from './WalletReport'

/** The last things a real wallet did. Give it a key per address. */
function WalletLook({ address }: { address: string }) {
  const [peek, setPeek] = useState<WalletPeek | null>(null)
  const [failed, setFailed] = useState(false)
  const [studying, setStudying] = useState(false)
  const [now] = useState(() => new Date().toISOString())

  useEffect(() => {
    let gone = false
    peekWallet(getState().rpcUrl, address)
      .then((found) => !gone && setPeek(found))
      .catch(() => !gone && setFailed(true))
    return () => {
      gone = true
    }
  }, [address])

  if (failed) {
    return (
      <p className="error" role="alert">
        could not read this wallet right now. the free connection may be busy,
        so try again in a moment.
      </p>
    )
  }
  if (!peek) {
    return (
      <p className="fine" role="status">
        reading their last transactions. this takes a few seconds.
      </p>
    )
  }

  const { trades, checked } = peek
  const usual = usualBuyUsd(trades)
  return (
    <div className="wallet-look">
      <p role="status">
        {checked === 0
          ? 'this address has no transactions. check that it is the right one.'
          : trades.length === 0
            ? `no trades in their last ${checked} transactions. there may be little to copy.`
            : `${trades.length} trades in their last ${checked} transactions, the newest ${formatSpan(trades[0].at, now)} ago.${
                usual === null ? '' : ` a usual buy is ${formatUsd(usual)}.`
              }`}
      </p>
      {trades.length > 0 && (
        <ul className="rows look-list" tabIndex={0} aria-label="their trades">
          {trades.map((trade) => (
            <li key={trade.id}>
              <span>
                {trade.side === 'buy' ? 'bought' : 'sold'}{' '}
                <strong>{trade.symbol}</strong>
              </span>
              <a
                href={`https://solscan.io/tx/${trade.signature}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {formatSpan(trade.at, now)} ago
              </a>
              <b>
                {trade.paidUsd === null ? 'swapped' : formatUsd(trade.paidUsd)}
              </b>
            </li>
          ))}
        </ul>
      )}
      {trades.length > 0 && (
        <p className="fine">
          dollar amounts use the price of sol right now.
        </p>
      )}
      {trades.length > 0 &&
        (studying ? (
          <WalletReport address={address} />
        ) : (
          <button
            type="button"
            className="small-button"
            onClick={() => setStudying(true)}
          >
            how well did they do?
          </button>
        ))}
    </div>
  )
}

export default WalletLook
