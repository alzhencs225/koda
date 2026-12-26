import { useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import { eraseVault } from '../state/vault'

/** Deletes everything koda saved in this browser, and the key to it. */
function EraseAll() {
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAsking(true)}>
        erase everything
      </button>
      {failed && (
        <p className="error" role="alert">
          this browser did not let koda erase its data. clear the data of this
          website in your browser settings.
        </p>
      )}
      {asking && (
        <ConfirmDialog
          title="erase everything?"
          confirmLabel="erase everything"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            eraseVault()
              .then(() => location.reload())
              .catch(() => setFailed(true))
          }}
        >
          <p>
            this deletes your traders, rules, trades, notes, settings, the list of
            real trades and your koda account from this browser. it cannot be
            undone. coins in your wallet stay there, but koda will not know that
            it bought them.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default EraseAll
