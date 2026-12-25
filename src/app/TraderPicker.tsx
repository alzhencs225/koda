import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { saveFollow } from '../engine/account'
import { updateAccount } from '../state/store'
import type { Follow, Mode } from '../types/koda'
import { shortAddress } from '../utils/format'
import { checkWalletAddress } from '../utils/validation'
import CopyDialog from './CopyDialog'
import { newFollow } from './newFollow'
import WalletLook from './WalletLook'

interface TraderPickerProps {
  mode: Mode
  follows: Follow[]
  /** Turn pretend trading on as soon as the first trader is saved. */
  startsAutopilot?: boolean
}

/** Takes the address of any Solana wallet. */
function TraderPicker({
  mode,
  follows,
  startsAutopilot = false,
}: TraderPickerProps) {
  const [draft, setDraft] = useState<Follow | null>(null)
  const [address, setAddress] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [looking, setLooking] = useState<string | null>(null)
  const addressId = useId()

  function handleLook() {
    const trimmed = address.trim()
    const problem = checkWalletAddress(trimmed, follows)
    setError(problem)
    if (!problem) setLooking(trimmed)
  }

  function handlePaste(event: FormEvent) {
    event.preventDefault()
    // Only trim. These addresses are case-sensitive.
    const trimmed = address.trim()
    const problem = checkWalletAddress(trimmed, follows)
    setError(problem)
    if (!problem) setDraft(newFollow(mode, trimmed, shortAddress(trimmed)))
  }

  return (
    <>
      <form className="paste" onSubmit={handlePaste}>
        <label htmlFor={addressId}>their solana wallet address</label>
        <div className="paste-row">
          <input
            id={addressId}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={address}
            aria-invalid={Boolean(error)}
            aria-describedby={`${addressId}-note`}
            onChange={(event) => {
              setAddress(event.target.value)
              setError(null)
              setLooking(null)
            }}
          />
          <button type="button" onClick={handleLook}>
            look first
          </button>
          <button type="submit" className="primary">
            copy wallet
          </button>
        </div>
        <p
          id={`${addressId}-note`}
          className={error ? 'error' : 'fine'}
          role={error ? 'alert' : undefined}
        >
          {error ??
            'koda needs the wallet address, not a username. only trades made after you add it are copied.'}
        </p>
        {looking && <WalletLook key={looking} address={looking} />}
      </form>

      {draft && (
        <CopyDialog
          mode={mode}
          follow={draft}
          isNew
          onClose={() => setDraft(null)}
          onSave={(follow) => {
            setAddress('')
            setLooking(null)
            updateAccount(mode, (account) => ({
              ...saveFollow(account, follow),
              autopilot:
                mode === 'practice' && (startsAutopilot || account.autopilot),
            }))
          }}
        />
      )}
    </>
  )
}

export default TraderPicker
