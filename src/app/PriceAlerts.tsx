import { useEffect, useState } from 'react'
import { alertCoins, ringAlerts } from '../engine/watchlist'
import type { PriceHit } from '../engine/watchlist'
import { fetchQuotes } from '../live/services'
import { getPrefs } from '../state/prefs'
import { getState, update, useKoda } from '../state/store'
import { formatPrice } from '../utils/format'
import { playTrade } from '../utils/sound'
import { notify } from './useAlerts'

const LOOK_MS = 15_000
/** More than this at once would push the page away. */
const MAX_SHOWN = 5

const keyOf = ({ id, side }: PriceHit) => `${id} ${side}`
const describe = ({ symbol, side, priceUsd }: PriceHit) =>
  `${symbol} ${side === 'above' ? 'rose' : 'fell'} to ${formatPrice(priceUsd)}`

/**
 * Watches the coins that have a price alert, on every page and also while koda
 * is in the background. A note stays until you close it.
 */
function PriceAlerts() {
  const { state } = useKoda()
  const [hits, setHits] = useState<PriceHit[]>([])
  const ids = alertCoins(state).join()

  useEffect(() => {
    if (!ids) return
    let gone = false
    async function look() {
      const quotes = await fetchQuotes(ids.split(','))
      if (gone) return
      const { state: next, hits: found } = ringAlerts(getState(), quotes)
      if (found.length === 0) return
      update(() => next)
      setHits((current) => {
        const older = current.filter(
          (hit) => !found.some((item) => keyOf(item) === keyOf(hit)),
        )
        return [...found, ...older].slice(0, MAX_SHOWN)
      })
      if (getPrefs().sound === 'on') playTrade('buy')
      for (const hit of found) {
        notify(describe(hit), 'you asked koda to tell you.', `koda-${hit.id}`)
      }
    }
    // Without prices there is nothing to say. It looks again by itself.
    const start = () => void look().catch(() => {})
    start()
    const timer = setInterval(start, LOOK_MS)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [ids])

  return (
    <div role="status">
      {hits.length > 0 && (
        <div className="price-hits">
          <ul>
            {hits.map((hit) => (
              <li key={keyOf(hit)}>{describe(hit)}</li>
            ))}
          </ul>
          <button type="button" onClick={() => setHits([])}>
            ok
          </button>
        </div>
      )}
    </div>
  )
}

export default PriceAlerts
