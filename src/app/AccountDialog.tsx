import { useState } from 'react'
import type { FormEvent } from 'react'
import Dialog from '../components/Dialog'
import {
  checkUsername,
  cleanUsername,
  newWords,
  readWords,
} from '../state/words'

interface AccountDialogProps {
  onClose: () => void
  onCreate: (username: string, words: string[]) => Promise<void>
}

type Step = 'name' | 'words' | 'check'

/** Pick a username, write down 12 words, and prove that you did. */
function AccountDialog({ onClose, onCreate }: AccountDialogProps) {
  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [words] = useState(newWords)
  const [typed, setTyped] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function goTo(next: Step) {
    setError(null)
    setStep(next)
  }

  function handleName(event: FormEvent) {
    event.preventDefault()
    const problem = checkUsername(name)
    if (problem) setError(problem)
    else goTo('words')
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(words.join(' '))
      setCopied(true)
    } catch {
      setError('your browser did not allow copying. write them down instead.')
    }
  }

  async function handleCheck(event: FormEvent) {
    event.preventDefault()
    const answer = readWords(typed)
    if ('problem' in answer) return setError(answer.problem)
    if (answer.words.join(' ') !== words.join(' ')) {
      return setError('those are not the same words, or the order is different.')
    }
    setBusy(true)
    setError(null)
    try {
      await onCreate(cleanUsername(name), words)
    } catch {
      setError('that did not work. nothing was changed.')
      setBusy(false)
    }
  }

  const problem = error && (
    <p className="error" role="alert">
      {error}
    </p>
  )

  return (
    <Dialog title="make a koda account" onClose={onClose}>
      {step === 'name' && (
        <form className="copy-form password-form" onSubmit={handleName}>
          <label>
            username
            <input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={20}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <p className="fine">
            no email needed. your account lives in this browser, encrypted.
          </p>
          {problem}
          <div className="dialog-actions">
            <button type="button" onClick={onClose}>
              cancel
            </button>
            <button type="submit" className="primary">
              get my 12 words
            </button>
          </div>
        </form>
      )}

      {step === 'words' && (
        <div className="copy-form">
          <p>
            these 12 words are your password. write them down in this order, or
            keep them in a password manager. nobody can bring them back.
          </p>
          <ol className="word-grid">
            {words.map((word, index) => (
              <li key={index}>{word}</li>
            ))}
          </ol>
          <p className="fine">
            they only open koda. they are not a wallet, and koda never asks for
            the seed phrase of your wallet.
          </p>
          {problem}
          <div className="dialog-actions">
            <button type="button" onClick={handleCopy}>
              {copied ? 'copied' : 'copy'}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => goTo('check')}
            >
              i saved them
            </button>
          </div>
        </div>
      )}

      {step === 'check' && (
        <form className="copy-form password-form" onSubmit={handleCheck}>
          <label>
            type or paste your 12 words
            <textarea
              rows={3}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          {problem}
          <div className="dialog-actions">
            <button type="button" onClick={() => goTo('words')}>
              show them again
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'one moment' : 'make my account'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export default AccountDialog
