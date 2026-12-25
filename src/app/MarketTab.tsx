import { useState } from 'react'
import type { FormEvent } from 'react'
import Sparkline from '../components/Sparkline'
import { openPositions } from '../engine/account'
import { SAMPLE_COINS } from '../engine/sampleData'
import { searchCoins } from '../live/services'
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

interface MarketTabProps {
  mode: Mode
  account: Account
}

const SORTS = [
  { id: 'value', label: 'biggest' },
  { id: 'up', label: 'going up' },
  { id: 'down', label: 'going down' },
] as const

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
function MarketTab({ mode, account }: MarketTabProps) {
  const [sort, setSort] = useState<(typeof SORTS)[number]['id']>('value')
  const [text, setText] = useState('')
  const [found, setFound] = useState<Record<string, CoinQuote> | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<PickedCoin | null>(null)

  const held = new Set(openPositions(account).map((item) => item.coinId))

  function practiceRows(): Row[] {
    const query = text.trim().toLowerCase()
    const change = (row: Row) => row.changePct ?? 0
    return SAMPLE_COINS.filter((coin) => coin.symbol.includes(query))
      .map((coin) => toRow(account, coin.symbol, coin))
      .sort((a, b) => {
        if (sort === 'up') return change(b) - change(a)
        if (sort === 'down') return change(a) - change(b)
        return (b.quote.marketCapUsd ?? 0) - (a.quote.marketCapUsd ?? 0)
      })
  }

  const rows =
    mode === 'practice'
      ? practiceRows()
      : Object.entries(found ?? account.coins)
          .filter(([id]) => found !== null || held.has(id))
          .map(([id, quote]) => toRow(account, id, quote))

  async function handleSearch(event: FormEvent) {
    event.preventDefault()
    if (mode === 'practice' || searching) return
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
          {mode === 'practice'
            ? 'found one you like? buy it yourself. every coin here is made up.'
            : 'real coins at real prices. click one for its chart, its safety checks and who is buying.'}
        </p>
      </div>

      <section>
        <form className="market-tools" onSubmit={handleSearch}>
          <input
            type="search"
            aria-label="search coins"
            placeholder={
              mode === 'practice' ? 'search coins' : 'coin name or address'
            }
            autoComplete="off"
            spellCheck={false}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {mode === 'live' ? (
            <button type="submit" className="primary" disabled={searching}>
              {searching ? 'searching' : 'search'}
            </button>
          ) : (
            <div className="chips small" role="group" aria-label="sort by">
              {SORTS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={sort === id}
                  onClick={() => setSort(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {rows.length === 0 ? (
          <p className="empty">
            {mode === 'live' && !found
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
                  {mode === 'live' && (
                    <a
                      href={`https://dexscreener.com/solana/${id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {shortAddress(id)}
                    </a>
                  )}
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
                  aria-label={`buy ${quote.symbol}`}
                  onClick={() => setPicked({ id, quote })}
                >
                  buy
                </button>
              </li>
            ))}
          </ul>
        )}
        {rows.some((row) => row.changePct !== null) && (
          <p className="fine">percentages cover the last 40 price updates.</p>
        )}
        {mode === 'live' && rows.length > 0 && (
          <p className="fine">
            anyone can copy the name of a coin. check that the address is the
            one you want.
          </p>
        )}
      </section>

      {mode === 'live' && <LiveScan account={account} />}

      {picked && (
        <BuyDialog
          mode={mode}
          account={account}
          coin={picked}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  )
}

export default MarketTab
