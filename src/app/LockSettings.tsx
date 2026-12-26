import { useId, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import Dialog from '../components/Dialog'
import { AWAY_CHOICES, getAway, lockNow, setAway } from '../state/awayLock'
import {
  exportVault,
  flushVault,
  importVault,
  readVaultFile,
  removeVaultLogin,
  setVaultLogin,
  vault,
  vaultMode,
} from '../state/vault'
import type { VaultMode } from '../state/vault'
import { download, readFile } from '../utils/download'
import AccountDialog from './AccountDialog'
import PasswordFields from './PasswordFields'

/** The username, kept inside the locked data to greet you. */
const NAME_KEY = 'koda_user'

const TEXT: Record<VaultMode, string> = {
  device:
    'your saved data is encrypted with a key that stays in this browser. make an account and koda asks for your username and 12 words each time it opens. no email, and you do not need one to use koda.',
  password:
    'your saved data is encrypted, and only your password opens it. koda asks for it each time the page opens.',
  account:
    'your saved data is encrypted, and only your username and 12 words open it. koda asks for them each time the page opens.',
}

/** Signing in is optional. It locks everything koda saves in this browser. */
function LockSettings() {
  const [mode, setMode] = useState(vaultMode)
  const [asking, setAsking] = useState<'account' | 'password' | null>(null)
  const [found, setFound] = useState<Record<string, string> | null>(null)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const [away, setAwayShown] = useState(getAway)
  const awayId = useId()
  const file = useRef<HTMLInputElement>(null)

  /** Does the work, then says how it went. */
  async function handle(work: () => Promise<unknown>, done: string) {
    try {
      await work()
      setNote({ text: done, bad: false })
    } catch {
      setNote({ text: 'that did not work. try again.', bad: true })
    }
    setMode(vaultMode())
  }

  async function lock(username: string | undefined, secret: string) {
    await setVaultLogin({ username, secret })
    vault.setItem(NAME_KEY, username ?? '')
    await flushVault()
    setMode(vaultMode())
    setAsking(null)
    setNote({
      text: username
        ? `welcome, ${username}. koda asks for your words next time.`
        : 'koda is locked with your password.',
      bad: false,
    })
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const [picked] = event.target.files ?? []
    event.target.value = ''
    if (!picked) return
    const items = readVaultFile(await readFile(picked))
    setFound(items)
    setNote(
      items ? null : { text: 'that is not a koda account file.', bad: true },
    )
  }

  const name = mode === 'account' ? vault.getItem(NAME_KEY) : null

  return (
    <>
      <p>
        {name && <strong>signed in as {name}. </strong>}
        {TEXT[mode]}
      </p>
      <div className="list-foot">
        {mode === 'device' ? (
          <>
            <button
              type="button"
              className="primary"
              onClick={() => setAsking('account')}
            >
              make an account
            </button>
            <button type="button" onClick={() => file.current?.click()}>
              i have an account file
            </button>
            <button type="button" onClick={() => setAsking('password')}>
              use a password instead
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="primary"
              onClick={() => void lockNow()}
            >
              sign out
            </button>
            <button
              type="button"
              onClick={() =>
                handle(
                  async () =>
                    download(
                      'koda-account.json',
                      await exportVault(),
                      'application/json',
                    ),
                  'saved. open this file on your other computer, in settings.',
                )
              }
            >
              save my account file
            </button>
            <button type="button" onClick={() => setAsking(mode)}>
              {mode === 'account' ? 'get new words' : 'change password'}
            </button>
            <button
              type="button"
              onClick={() =>
                handle(async () => {
                  await removeVaultLogin()
                  vault.setItem(NAME_KEY, '')
                }, 'koda opens without signing in now.')
              }
            >
              stop signing in
            </button>
          </>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={handleFile}
      />
      {note && (
        <p className={note.bad ? 'error' : 'fine'} role="status">
          {note.text}
        </p>
      )}
      {mode !== 'device' && (
        <>
          <p id={awayId}>lock koda when nobody touches it for a while.</p>
          <div className="chips small" role="group" aria-labelledby={awayId}>
            {AWAY_CHOICES.map((minutes) => (
              <button
                key={minutes}
                type="button"
                aria-pressed={away === minutes}
                onClick={() => {
                  setAway(minutes)
                  setAwayShown(minutes)
                }}
              >
                {minutes === 0 ? 'never' : `${minutes} minutes`}
              </button>
            ))}
          </div>
          {away > 0 && (
            <p className="fine">
              autopilot stops while koda is locked, so it cannot sell for you
              then.
            </p>
          )}
        </>
      )}
      <p className="fine">
        koda has no server, so an account does not follow you around by itself.
        to use it on another computer, move your account file there and sign in
        with the same username and words.
      </p>

      {asking === 'account' && (
        <AccountDialog
          onClose={() => setAsking(null)}
          onCreate={(username, words) => lock(username, words.join(' '))}
        />
      )}
      {asking === 'password' && (
        <Dialog title="lock koda" onClose={() => setAsking(null)}>
          <p className="dialog-note">
            nobody can reset this password, not even the person who made koda. if
            you forget it, your koda data is gone. your wallet and your coins are
            not touched. never use your wallet's seed phrase here.
          </p>
          <PasswordFields
            isNew
            confirmLabel="lock with password"
            onCancel={() => setAsking(null)}
            onSubmit={async (password) => {
              await lock(undefined, password)
              return null
            }}
          />
        </Dialog>
      )}
      {found && (
        <ConfirmDialog
          title="open this account here?"
          confirmLabel="open account"
          onClose={() => setFound(null)}
          onConfirm={() =>
            handle(async () => {
              await importVault(found)
              location.reload()
            }, 'opening your account.')
          }
        >
          <p>
            it replaces the traders, rules and trades that koda saved in this
            browser. it cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default LockSettings
