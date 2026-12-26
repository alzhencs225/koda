import { useState } from 'react'
import { updateBook, useBook } from '../state/realBook'

/** Takes your yes to real trades back, until you read the warning again. */
function RealSwitch() {
  const { agreed, maxTradeUsd, maxDayUsd } = useBook()
  const [error, setError] = useState(false)
  if (!agreed) {
    return (
      <p className="fine">
        real trades are off. to turn them on, open live mode, read the warning
        and set your limits.
      </p>
    )
  }
  return (
    <>
      <p>
        real trades are possible, up to ${maxTradeUsd} each and ${maxDayUsd} a
        day, and only with your yes in your wallet. turned off, koda prepares no
        real trade, not even a sale. your coins stay in your wallet.
      </p>
      <button
        type="button"
        onClick={() =>
          updateBook((book) => ({ ...book, agreed: false }))
            .then(() => setError(false))
            .catch(() => setError(true))
        }
      >
        turn real trades off
      </button>
      {error && (
        <p className="error" role="alert">
          koda could not save that. try again.
        </p>
      )}
    </>
  )
}

export default RealSwitch
