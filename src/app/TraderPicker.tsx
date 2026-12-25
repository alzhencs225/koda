import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import TraderFace from '../components/TraderFace'
import { saveFollow } from '../engine/account'
import { SAMPLE_TRADERS } from '../engine/sampleData'
import { updateAccount } from '../state/store'
import type { Follow, Mode } from '../types/koda'
import { shortAddress } from '../utils/format'
import { checkWalletAddress } from '../utils/validation'
import CopyDialog from './CopyDialog'
import WalletLook from './WalletLook'

interface TraderPickerProps {
  mode: Mode
  follows: Follow[]
  /** Turn autopilot on as soon as the first trader is saved. */
  startsAutopilot?: boolean
}

function newFollow(id: string, name: string): Follow {
  return {
    id,
    name,
    active: true,
    sizeMode: 'fixed',
    sizeUsd: 50,
    sizePct: 5,
    exitMode: 'mirror',
    takeProfitPct: 0,
    stopLossPct: 50,
  }
}

/** Practice offers the sample traders. Live takes a real wallet address. */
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

  const available = SAMPLE_TRADERS.filter(
    (trader) => !follows.some((follow) => follow.id === trader.id),
  )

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
    if (!problem) setDraft(newFollow(trimmed, shortAddress(trimmed)))
  }

  return (
    <>
      {mode === 'practice' ? (
        <>
          <ul className="trader-grid">
            {available.map((trader) => (
              <li key={trader.id} className="trader-card">
                <TraderFace id={trader.id} />
                <div>
                  <h3>{trader.name}</h3>
                  <span>{trader.style}</span>
                </div>
                <p>{trader.description}</p>
                <button
                  type="button"
                  className="primary"
                  onClick={() => setDraft(newFollow(trader.id, trader.name))}
                >
                  copy {trader.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="fine">
            {available.length === 0
              ? 'you already copy all five. switch to live to copy real wallets.'
              : 'these five are characters we made up, trading made-up coins. switch to live to copy real wallets.'}
          </p>
        </>
      ) : (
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
      )}

      {draft && (
        <CopyDialog
          follow={draft}
          isNew
          onClose={() => setDraft(null)}
          onSave={(follow) => {
            setAddress('')
            setLooking(null)
            updateAccount(mode, (account) => ({
              ...saveFollow(account, follow),
              autopilot: startsAutopilot || account.autopilot,
            }))
          }}
        />
      )}
    </>
  )
}

export default TraderPicker
