import { useState } from 'react'
import type { FormEvent } from 'react'
import Dialog from '../components/Dialog'
import { MAX_FALL_PCT, MAX_RISE_PCT, setPriceAlert } from '../engine/watchlist'
import { update } from '../state/store'
import type { WatchedCoin } from '../types/koda'
import { formatPrice } from '../utils/format'
import { parseAmount } from '../utils/validation'
import { describeAlert } from '../utils/describeAlert'

interface PriceAlertDialogProps {
  coin: WatchedCoin
  priceUsd: number
  onClose: () => void
}

/** Null for an empty box, undefined for something that does not make sense. */
function read(text: string, most: number): number | null | undefined {
  if (text.trim() === '') return null
  const percent = parseAmount(text)
  return percent !== null && percent > 0 && percent <= most ? percent : undefined
}

/** Pick how far a coin has to move before koda tells you. */
function PriceAlertDialog({ coin, priceUsd, onClose }: PriceAlertDialogProps) {
  const [rise, setRise] = useState('')
  const [fall, setFall] = useState('')
  // The price in the window must not move while you type.
  const [start] = useState(priceUsd)
  const risePct = read(rise, MAX_RISE_PCT)
  const fallPct = read(fall, MAX_FALL_PCT)
  const wrong = risePct === undefined || fallPct === undefined
  const { aboveUsd, belowUsd } = coin
  const isSet = aboveUsd !== undefined || belowUsd !== undefined

  function save(event: FormEvent) {
    event.preventDefault()
    if (wrong) return
    update((state) =>
      setPriceAlert(state, coin.id, {
        aboveUsd: risePct ? start * (1 + risePct / 100) : undefined,
        belowUsd: fallPct ? start * (1 - fallPct / 100) : undefined,
      }),
    )
    onClose()
  }

  return (
    <Dialog title={`price alert for ${coin.symbol}`} onClose={onClose}>
      <form className="copy-form" onSubmit={save}>
        <p>the price is {formatPrice(start)} now.</p>
        {isSet && (
          <p className="plan">
            set now: {describeAlert(coin)}. saving replaces it.
          </p>
        )}
        <fieldset>
          <legend>tell me when it</legend>
          <div className="target-inputs">
            <label>
              rises by
              <span className="chip-input">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="rise in percent"
                  aria-invalid={risePct === undefined}
                  value={rise}
                  onChange={(event) => setRise(event.target.value)}
                />
                <span aria-hidden="true">%</span>
              </span>
              {risePct ? formatPrice(start * (1 + risePct / 100)) : 'off'}
            </label>
            <label>
              falls by
              <span className="chip-input">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="fall in percent"
                  aria-invalid={fallPct === undefined}
                  value={fall}
                  onChange={(event) => setFall(event.target.value)}
                />
                <span aria-hidden="true">%</span>
              </span>
              {fallPct ? formatPrice(start * (1 - fallPct / 100)) : 'off'}
            </label>
          </div>
        </fieldset>
        {wrong && (
          <p className="error" role="alert">
            use a rise up to {MAX_RISE_PCT.toLocaleString('en-US')}% and a fall
            up to {MAX_FALL_PCT}%, or leave a box empty.
          </p>
        )}
        <p className="fine">
          each alert rings once, while koda is open in this browser. it never
          buys or sells anything.
        </p>
        <div className="dialog-actions">
          {isSet && (
            <button
              type="button"
              onClick={() => {
                update((state) => setPriceAlert(state, coin.id, {}))
                onClose()
              }}
            >
              remove alert
            </button>
          )}
          <button
            type="submit"
            className="primary"
            disabled={wrong || (risePct === null && fallPct === null)}
          >
            save alert
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export default PriceAlertDialog
