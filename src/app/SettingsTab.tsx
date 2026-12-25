import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import { COPY_GAP } from '../engine/account'
import { checkConnection } from '../live/services'
import { resetAccount, update } from '../state/store'
import type { Mode } from '../types/koda'
import { checkRpcUrl } from '../utils/validation'
import AlertSettings from './AlertSettings'
import Backup from './Backup'
import LockSettings from './LockSettings'
import WalletConnectBar from './WalletConnectBar'

interface SettingsTabProps {
  mode: Mode
  rpcUrl: string
}

function SettingsTab({ mode, rpcUrl }: SettingsTabProps) {
  const [confirming, setConfirming] = useState(false)
  const [url, setUrl] = useState(rpcUrl)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const [checking, setChecking] = useState(false)
  const id = useId()

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const trimmed = url.trim()
    setChecking(true)
    // Going back to the public one is always fine, also while it is busy.
    const problem =
      checkRpcUrl(trimmed) ?? (trimmed ? await checkConnection(trimmed) : null)
    const bad = problem !== null
    if (!bad) update((state) => ({ ...state, rpcUrl: trimmed }))
    setNote(
      bad
        ? { text: problem, bad }
        : {
            text: trimmed
              ? 'saved. it answers, and it is the real solana network.'
              : 'saved. koda uses the free public connection.',
            bad,
          },
    )
    setChecking(false)
  }

  return (
    <>
      <div className="page-head">
        <h1>settings</h1>
      </div>

      <div className="settings">
        <section>
          <h2>your {mode} account</h2>
          <p>
            {mode === 'live'
              ? 'live trades with the real sol in the wallet you link. each trade opens your wallet, and autopilot is off every time you open koda.'
              : `practice is the real solana market with a pretend $1,000. each buy costs ${COPY_GAP * 100}% extra and each sale returns ${COPY_GAP * 100}% less, because a copy always lands late. network fees are not included.`}
          </p>
          <button type="button" onClick={() => setConfirming(true)}>
            {mode === 'live' ? 'start live over' : 'start practice over with $1,000'}
          </button>
        </section>

        <section>
          <h2>solana connection</h2>
          <p>
            koda reads wallets through a free public connection. if it feels
            slow, paste your own rpc address from a provider.
          </p>
          <form className="paste" onSubmit={handleSave}>
            <label htmlFor={id}>your rpc address (optional)</label>
            <div className="paste-row">
              <input
                id={id}
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                value={url}
                aria-invalid={note?.bad ?? false}
                onChange={(event) => {
                  setUrl(event.target.value)
                  setNote(null)
                }}
              />
              <button type="submit" disabled={checking}>
                {checking ? 'checking' : 'save'}
              </button>
            </div>
            {note && (
              <p className={note.bad ? 'error' : 'fine'} role="status">
                {note.text}
              </p>
            )}
          </form>
        </section>

        <section>
          <h2>your wallet</h2>
          <p>
            only for live mode. koda never asks for your wallet's
            seed phrase or private key. each trade opens your wallet, and nothing
            moves until you approve it there.
          </p>
          <WalletConnectBar />
        </section>

        <section>
          <h2>your koda account</h2>
          <LockSettings />
        </section>

        <section>
          <h2>alerts</h2>
          <AlertSettings />
        </section>

        <section>
          <h2>your data</h2>
          <p>
            everything is saved in this browser, encrypted. the wallets you
            copy are looked up through the solana connection above. coin prices
            and searches go to dexscreener, charts and buyers come from
            geckoterminal, and jupiter has the coin lists and prepares real trades.
          </p>
          <Backup />
        </section>
      </div>

      {confirming && (
        <ConfirmDialog
          title={`start ${mode} over?`}
          confirmLabel="start over"
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            resetAccount(mode)
            location.hash = '#/app'
          }}
        >
          <p>
            this removes the traders, rules, trades and history of your {mode}{' '}
            account. it cannot be undone.
            {mode === 'live' &&
              ' coins in your wallet stay there, and the list of real trades stays too, so you can still sell them.'}
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default SettingsTab
