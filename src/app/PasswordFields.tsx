import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { checkPassword } from '../state/seal'

interface PasswordFieldsProps {
  /** Asks twice and checks the length. */
  isNew: boolean
  confirmLabel: string
  onCancel: () => void
  /** Returns what went wrong, or null. */
  onSubmit: (password: string) => Promise<string | null>
}

function PasswordFields({
  isNew,
  confirmLabel,
  onCancel,
  onSubmit,
}: PasswordFieldsProps) {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const id = useId()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const problem = isNew ? checkPassword(password, again) : null
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      setError(await onSubmit(password))
    } catch {
      setError('that did not work. nothing was changed.')
    }
    setBusy(false)
  }

  return (
    <form className="copy-form password-form" onSubmit={handleSubmit}>
      <label htmlFor={`${id}-one`}>
        password
        <input
          id={`${id}-one`}
          type="password"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {isNew && (
        <label htmlFor={`${id}-two`}>
          the same password again
          <input
            id={`${id}-two`}
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(event) => setAgain(event.target.value)}
          />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" onClick={onCancel}>
          cancel
        </button>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'one moment' : confirmLabel}
        </button>
      </div>
    </form>
  )
}

export default PasswordFields
