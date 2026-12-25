import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Sparkline from '../components/Sparkline'
import { openPositions } from '../engine/account'
import { fetchQuotes, searchCoins } from '../live/services'
import type { CoinQuote } from '../live/services'
import type { Account, Mode } from '../types/koda'
import {
  formatCompactUsd,
  formatPrice,
  formatSignedPercent,
  shortAddress,
  toneOf,
} from '../utils/format'
import BuyDialog from './BuyDialog'
import type { PickedCoin } from './BuyDialog'
import LiveScan from './LiveScan'
import Watchlist from './Watchlist'

interface MarketTabProps {
  mode: Mode
  account: Account
  /** The address of a coin that a link asked for. */
  linked?: string
}

interface Row extends PickedCoin {
  trail: number[]
  /** Percent over the recent prices, or null without enough of them. */
  changePct: number | null
}

function toRow(account: Account, id: string, quote: CoinQuote): Row {
  const known = account.coins[id]
  const trail = known?.trail ?? []
  return {
    id,
    quote: known ?? quote,
    trail,
    changePct:
      trail.length > 1 ? (trail[trail.length - 1] / trail[0] - 1) * 100 : null,
  }
}

/** Find a coin and buy it yourself, without waiting for a trader. */
function MarketTab({ mode, account, linked }: MarketTabProps) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<Record<string, CoinQuote> | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<PickedCoin | null>(null)

  useEffect(() => {
    if (!linked) return
    let gone = false
    fetchQuotes([linked])
      .then(({ [linked]: quote }) => {
        if (gone) return
        if (quote) setPicked({ id: linked, quote, linked: true })
        else setError('the coin in that link has no price right now.')
      })
      .catch(() => !gone && setError('could not open the coin in that link.'))
    return () => {
      gone = true
    }
  }, [linked])

  function closeBuy() {
    setPicked(null)
    // Without this, a reload would open the same coin again.
    if (linked) location.hash = '#/app/market'
  }

  const held = new Set(openPositions(account).map((item) => item.coinId))

  const rows = Object.entries(found ?? account.coins)
    .filter(([id]) => found !== null || held.has(id))
    .map(([id, quote]) => toRow(account, id, quote))

  async function handleSearch(event: FormEvent) {
    event.preventDefault()
    if (searching) return
    const query = text.trim()
    if (query === '') {
      setFound(null)
      return
    }
    setSearching(true)
    setError(null)
    try {
      setFound(await searchCoins(query))
    } catch {
      setError('the search did not work. try again in a moment.')
    }
    setSearching(false)
  }

  return (
    <>
      <div className="page-head">
        <h1>market</h1>
        <p>
          real coins at real prices. open one for its chart, what its maker can
          still do, and who is trading it.{' '}
          {mode === 'practice'
            ? 'orders here use pretend money.'
            : 'orders here use your own sol.'}
        </p>
      </div>

      <section>
        <form className="market-tools" onSubmit={handleSearch}>
          <input
            type="search"
            aria-label="search coins"
            placeholder="coin name or address"
            autoComplete="off"
            spellCheck={false}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="primary" disabled={searching}>
            {searching ? 'searching' : 'search'}
          </button>
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {rows.length === 0 ? (
          <p className="empty">
            {!found
              ? 'search for any solana coin, or pick one from the scanner below.'
              : 'no coin with that name.'}
          </p>
        ) : (
          <ul className="rows market">
            {rows.map(({ id, quote, trail, changePct }) => (
              <li key={id} className="coin">
                <div>
                  <strong>{quote.symbol}</strong>
                  {held.has(id) && <span className="held">you hold it</span>}
                  <p>
                    {quote.marketCapUsd === null
                      ? 'total value unknown'
                      : `${formatCompactUsd(quote.marketCapUsd)} total`}
                    {quote.liquidityUsd !== null &&
                      `, ${formatCompactUsd(quote.liquidityUsd)} liquidity`}
                  </p>
                  <a
                    href={`https://dexscreener.com/solana/${id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {shortAddress(id)}
                  </a>
                </div>
                <Sparkline prices={trail} />
                <p className="amount">
                  {formatPrice(quote.priceUsd)}
                  {changePct !== null && (
                    <span className={toneOf(changePct)}>
                      {formatSignedPercent(changePct)}
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  aria-label={`open ${quote.symbol}`}
                  onClick={() => setPicked({ id, quote })}
                >
                  open
                </button>
              </li>
            ))}
          </ul>
        )}
        {rows.some((row) => row.changePct !== null) && (
          <p className="fine">percentages cover the last 40 price updates.</p>
        )}
        {rows.length > 0 && (
          <p className="fine">
            anyone can copy the name of a coin. check that the address is the
            one you want.
          </p>
        )}
      </section>

      <Watchlist onOpen={setPicked} />

      <LiveScan mode={mode} account={account} />

      {picked && (
        <BuyDialog
          mode={mode}
          account={account}
          coin={picked}
          onClose={closeBuy}
        />
      )}
    </>
  )
}

export default MarketTab
