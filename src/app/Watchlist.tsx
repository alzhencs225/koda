import { useEffect, useState } from 'react'
import { toggleWatch, watchedOf } from '../engine/watchlist'
import { fetchQuotes } from '../live/services'
import type { CoinQuote } from '../live/services'
import { update, useKoda } from '../state/store'
import {
  formatPrice,
  formatSignedPercent,
  formatTime,
  toneOf,
} from '../utils/format'
import type { PickedCoin } from './BuyDialog'

const REFRESH_MS = 30_000

/** The coins you watch, with how far each one moved since you added it. */
function Watchlist({ onOpen }: { onOpen: (coin: PickedCoin) => void }) {
  const { state } = useKoda()
  const coins = watchedOf(state)
  const ids = coins.map((coin) => coin.id).join()
  const [quotes, setQuotes] = useState<Record<string, CoinQuote>>({})
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!ids) return
    let gone = false
    const look = () => {
      // Rest while nobody is looking.
      if (document.hidden) return
      fetchQuotes(ids.split(','))
        .then((found) => {
          if (gone) return
          setQuotes(found)
          setFailed(false)
        })
        .catch(() => !gone && setFailed(true))
    }
    look()
    const timer = setInterval(look, REFRESH_MS)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [ids])

  if (coins.length === 0) return null
  return (
    <section>
      <h2>your watchlist</h2>
      <ul className="rows watchlist">
        {coins.map((coin) => {
          const quote = quotes[coin.id]
          const change = quote && (quote.priceUsd / coin.fromUsd - 1) * 100
          return (
            <li key={coin.id}>
              <div>
                <strong>{coin.symbol}</strong>
                <p>
                  {formatPrice(coin.fromUsd)} on {formatTime(coin.since)}
                </p>
              </div>
              <p className="amount">
                {quote ? formatPrice(quote.priceUsd) : 'no price yet'}
                {change !== undefined && (
                  <span className={toneOf(change)}>
                    {formatSignedPercent(change)}
                  </span>
                )}
              </p>
              <div className="row-buttons">
                <button
                  type="button"
                  aria-label={`open ${coin.symbol} from your watchlist`}
                  disabled={!quote}
                  onClick={() => quote && onOpen({ id: coin.id, quote })}
                >
                  open
                </button>
                <button
                  type="button"
                  aria-label={`remove ${coin.symbol} from your watchlist`}
                  onClick={() =>
                    update((current) =>
                      toggleWatch(
                        current,
                        { ...coin, priceUsd: coin.fromUsd },
                        new Date().toISOString(),
                      ),
                    )
                  }
                >
                  remove
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {failed && (
        <p className="fine" role="status">
          the last price check did not work. it tries again by itself.
        </p>
      )}
    </section>
  )
}

export default Watchlist
