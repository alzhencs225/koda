import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import { COPY_GAP } from '../engine/account'
import { resetAccount, update } from '../state/store'
import type { Mode } from '../types/koda'
import { checkRpcUrl } from '../utils/validation'
import AlertSettings from './AlertSettings'
import Backup from './Backup'
import WalletConnectBar from './WalletConnectBar'

interface SettingsTabProps {
  mode: Mode
  rpcUrl: string
}

function SettingsTab({ mode, rpcUrl }: SettingsTabProps) {
  const [confirming, setConfirming] = useState(false)
  const [url, setUrl] = useState(rpcUrl)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const id = useId()

  function handleSave(event: FormEvent) {
    event.preventDefault()
    const trimmed = url.trim()
    const problem = checkRpcUrl(trimmed)
    if (!problem) update((state) => ({ ...state, rpcUrl: trimmed }))
    setNote({ text: problem ?? 'saved.', bad: Boolean(problem) })
  }

  return (
    <>
      <div className="page-head">
        <h1>settings</h1>
      </div>

      <section>
        <h2>your {mode} account</h2>
        <p>
          {mode === 'live'
            ? 'live follows real wallets and real coins at real prices. the balance you see is paper money. real trades are separate, and off until you set them up. '
            : 'practice has made-up traders and a made-up market. '}
          each copied buy costs {COPY_GAP * 100}% extra and each sale returns{' '}
          {COPY_GAP * 100}% less, because a copy always lands late. network fees
          are not included.
        </p>
        <button type="button" onClick={() => setConfirming(true)}>
          start {mode} over with $1,000
        </button>
      </section>

      <section>
        <h2>solana connection</h2>
        <p>
          live mode reads wallets through a free public connection. if it feels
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
            <button type="submit">save</button>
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
          optional, and only for real trades. koda never asks for your seed
          phrase or private key. each trade opens your wallet, and nothing
          moves until you approve it there.
        </p>
        <WalletConnectBar />
      </section>

      <section>
        <h2>alerts</h2>
        <AlertSettings />
      </section>

      <section>
        <h2>your data</h2>
        <p>
          everything is saved in this browser. in live mode, the wallets you
          copy are looked up through the solana connection above. coin prices
          and searches go to dexscreener, the scanner and charts use
          geckoterminal, and real trades are prepared by jupiter.
        </p>
        <Backup />
      </section>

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
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default SettingsTab
