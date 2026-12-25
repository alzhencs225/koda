import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import Dialog from '../components/Dialog'
import {
  isLockedBackup,
  lockBackup,
  readBackup,
  unlockBackup,
} from '../state/backup'
import { getState, update } from '../state/store'
import type { AppState } from '../types/koda'
import { download } from '../utils/download'
import PasswordFields from './PasswordFields'

const UNREADABLE =
  'that file is not a backup this version of koda can read. nothing was changed.'

/** Save everything to a file, or bring it back on another computer. */
function Backup() {
  const picker = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState<AppState | null>(null)
  const [saving, setSaving] = useState(false)
  /** A locked file that waits for its password. */
  const [locked, setLocked] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setNote(null)
    const text = await file.text().catch(() => '')
    // Lets you pick the same file again.
    input.value = ''
    if (isLockedBackup(text)) setLocked(text)
    else handleText(text)
  }

  function handleText(text: string) {
    const backup = readBackup(text, getState().rpcUrl)
    if (backup) setLoaded(backup)
    else setNote({ text: UNREADABLE, bad: true })
  }

  return (
    <>
      <div className="list-foot">
        <button
          type="button"
          onClick={() => setSaving(true)}
        >
          save a backup
        </button>
        <button type="button" onClick={() => picker.current?.click()}>
          load a backup
        </button>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          aria-label="backup file"
          hidden
          onChange={handleFile}
        />
      </div>
      {note && (
        <p className={note.bad ? 'error' : 'fine'} role="status">
          {note.text}
        </p>
      )}
      {saving && (
        <Dialog title="save a backup" onClose={() => setSaving(false)}>
          <p className="dialog-note">
            the file is encrypted with a password you choose. you need it to load
            the backup again, and nobody can reset it.
          </p>
          <PasswordFields
            isNew
            confirmLabel="save backup"
            onCancel={() => setSaving(false)}
            onSubmit={async (password) => {
              const text = await lockBackup(getState(), password)
              download('koda-backup.json', text, 'application/json')
              setSaving(false)
              return null
            }}
          />
        </Dialog>
      )}
      {locked && (
        <Dialog title="open your backup" onClose={() => setLocked(null)}>
          <PasswordFields
            isNew={false}
            confirmLabel="open"
            onCancel={() => setLocked(null)}
            onSubmit={async (password) => {
              const text = await unlockBackup(locked, password)
              if (text === null) return 'that is not the right password.'
              setLocked(null)
              handleText(text)
              return null
            }}
          />
        </Dialog>
      )}
      {loaded && (
        <ConfirmDialog
          title="load this backup?"
          confirmLabel="load backup"
          onClose={() => setLoaded(null)}
          onConfirm={() => {
            update(() => loaded)
            setNote({ text: 'backup loaded. autopilot is paused.', bad: false })
          }}
        >
          <p>
            it replaces everything in this browser: traders, rules and trades,
            in practice and in live. it cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default Backup
