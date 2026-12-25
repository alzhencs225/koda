import { useState } from 'react'
import type { FormEvent } from 'react'
import { updateBook, useBook } from '../state/realBook'
import { parseAmount } from '../utils/validation'

interface RealSetupProps {
  confirmLabel: string
  onDone?: () => void
  onCancel?: () => void
}

/** Read the warning and set limits. */
function RealSetup({ confirmLabel, onDone, onCancel }: RealSetupProps) {
  const book = useBook()
  const [trade, setTrade] = useState(String(book.maxTradeUsd))
  const [day, setDay] = useState(String(book.maxDayUsd))
  const [agreed, setAgreed] = useState(book.agreed)
  const [error, setError] = useState<string | null>(null)

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const maxTradeUsd = parseAmount(trade)
    const maxDayUsd = parseAmount(day)
    if (maxTradeUsd === null || maxDayUsd === null) {
      setError('type both limits in dollars.')
      return
    }
    if (maxTradeUsd > maxDayUsd) {
      setError('the limit for a day has to be at least the limit per trade.')
      return
    }
    try {
      await updateBook((current) => ({
        ...current,
        agreed,
        maxTradeUsd,
        maxDayUsd,
      }))
      onDone?.()
    } catch (problem) {
      setError(`${(problem as Error).message}.`)
    }
  }

  return (
    <form className="copy-form" onSubmit={handleSave}>
      <div className="limit-row">
        <label>
          most per trade, in dollars
          <input
            inputMode="decimal"
            autoComplete="off"
            value={trade}
            onChange={(event) => setTrade(event.target.value)}
          />
        </label>
        <label>
          most per day, in dollars
          <input
            inputMode="decimal"
            autoComplete="off"
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </label>
      </div>
      <label className="agree-line">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        <span>
          i am an adult where i live, or an adult is doing this with me. most
          small coins lose value, and i can lose everything i put in.
        </span>
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        {onCancel && (
          <button type="button" onClick={onCancel}>
            cancel
          </button>
        )}
        <button type="submit" className="primary" disabled={!agreed}>
          {confirmLabel}
        </button>
      </div>
    </form>
  )
}

export default RealSetup
