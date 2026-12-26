import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { eraseVault, unlockVault, vaultMode } from '../state/vault'
import { cleanUsername, readWords } from '../state/words'
import Credit from './Credit'
import Wordmark from './Wordmark'

const FREE_TRIES = 5
const MAX_WAIT_S = 60

/**
 * Slows down someone who guesses by hand. A program that copied the saved data
 * does not use this page: against that, only a long secret helps.
 */
const waitAfter = (misses: number) =>
  misses < FREE_TRIES ? 0 : Math.min(MAX_WAIT_S, 5 * 2 ** (misses - FREE_TRIES))

/** Sign in with a username and 12 words, or only a password. */
function LockScreen({ onOpen }: { onOpen: () => void }) {
  const [isAccount] = useState(() => vaultMode() === 'account')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const misses = useRef(0)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    let login = { username: undefined as string | undefined, secret: password }
    if (isAccount) {
      const answer = readWords(password)
      if ('problem' in answer) return setError(answer.problem)
      login = {
        username: cleanUsername(username),
        secret: answer.words.join(' '),
      }
    }
    setBusy(true)
    setError(null)
    try {
      if (await unlockVault(login)) return onOpen()
      const problem = isAccount
        ? 'that username and those words do not fit together.'
        : 'that is not the right password.'
      misses.current += 1
      const wait = waitAfter(misses.current)
      setError(wait ? `${problem} try again in ${wait} seconds.` : problem)
      if (wait) await new Promise((done) => setTimeout(done, wait * 1000))
    } catch {
      setError('koda could not open your saved data.')
    }
    setBusy(false)
  }

  async function handleErase() {
    try {
      await eraseVault()
      location.reload()
    } catch {
      setError(
        'this browser did not let koda erase its data. clear the data of this website in your browser settings.',
      )
    }
  }

  return (
    <main className="lock-screen">
      <Wordmark href="#/" />
      <h1>{isAccount ? 'sign in to koda.' : 'koda is locked.'}</h1>
      <form className="password-form" onSubmit={handleSubmit}>
        {isAccount && (
          <label>
            username
            <input
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
        )}
        <label>
          {isAccount ? 'your 12 koda words' : 'your koda password'}
          <input
            type={visible ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus={!isAccount}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {isAccount && (
          <>
            <label className="agree-line">
              <input
                type="checkbox"
                checked={visible}
                onChange={(event) => setVisible(event.target.checked)}
              />
              <span>show the words</span>
            </label>
            <p className="fine">
              only the words koda gave you. never your wallet's seed phrase.
            </p>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary large" disabled={busy}>
          {busy ? 'one moment' : isAccount ? 'sign in' : 'open'}
        </button>
      </form>
      {!forgot ? (
        <button type="button" className="link" onClick={() => setForgot(true)}>
          {isAccount ? 'i lost my words' : 'i forgot my password'}
        </button>
      ) : (
        <div className="lock-forgot">
          <p>
            nobody can bring {isAccount ? 'them' : 'it'} back. you can start over, which erases your koda
            traders, rules and trades in this browser. your wallet and coins are
            not touched.
          </p>
          <button type="button" onClick={handleErase}>
            erase and start over
          </button>
        </div>
      )}
      <Credit />
    </main>
  )
}

export default LockScreen
