import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import { makeBackup, readBackup } from '../state/backup'
import { getState, update } from '../state/store'
import type { AppState } from '../types/koda'
import { download } from '../utils/download'

/** Save everything to a file, or bring it back on another computer. */
function Backup() {
  const picker = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState<AppState | null>(null)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setNote(null)
    const text = await file.text().catch(() => '')
    // Lets you pick the same file again.
    input.value = ''
    const backup = readBackup(text, getState().rpcUrl)
    if (backup) setLoaded(backup)
    else {
      setNote({
        text: 'that file is not a backup this version of koda can read. nothing was changed.',
        bad: true,
      })
    }
  }

  return (
    <>
      <div className="list-foot">
        <button
          type="button"
          onClick={() =>
            download(
              'koda-backup.json',
              makeBackup(getState()),
              'application/json',
            )
          }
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
