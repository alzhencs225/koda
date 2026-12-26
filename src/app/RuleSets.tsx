import { useState } from 'react'
import type { FormEvent } from 'react'
import Dialog from '../components/Dialog'
import { describeRules } from '../engine/rules'
import {
  applySetup,
  isInUse,
  makeSetup,
  MAX_SETS,
  readSetup,
  removeSet,
  saveSet,
  setsOf,
  weakerThan,
} from '../state/setup'
import type { Setup } from '../state/setup'
import { update, updateAccount, useKoda } from '../state/store'
import type { Account, Mode } from '../types/koda'

interface RuleSetsProps {
  mode: Mode
  account: Account
}

/** Your own rule sets, and codes to swap them with friends. */
function RuleSets({ mode, account }: RuleSetsProps) {
  const sets = setsOf(useKoda().state)
  const [name, setName] = useState('')
  const [typed, setTyped] = useState('')
  const [bad, setBad] = useState(false)
  const [sharing, setSharing] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  /** Rules that wait for your yes. */
  const [found, setFound] = useState<Setup | null>(null)

  // The same name replaces a set, so that always fits.
  const full =
    sets.length >= MAX_SETS &&
    sets.every((set) => set.name !== name.trim().toLowerCase())

  function handleSave(event: FormEvent) {
    event.preventDefault()
    update((state) => saveSet(state, name, account))
    setName('')
  }

  function handleCode(event: FormEvent) {
    event.preventDefault()
    const setup = readSetup(typed)
    setBad(setup === null)
    if (!setup) return
    setFound(setup)
    setTyped('')
  }

  function share(setup: Setup) {
    setCopied(false)
    setSharing(makeSetup(setup))
  }

  const lost = found ? weakerThan(found.rules, account.rules) : []

  return (
    <section>
      <h2>your own sets</h2>
      <p className="fine">
        save the rules you have now under a name, and switch between sets. a code
        sends them to a friend. it holds rules and your never list, but no
        wallets, trades or money.
      </p>
      {sets.length > 0 && (
        <ul className="rows set-list">
          {sets.map((set) => (
            <li key={set.name}>
              <div>
                <strong>{set.name}</strong>
                <p className="fine">
                  {isInUse(set, account)
                    ? 'in use now'
                    : `${describeRules(set.rules).length} rules on`}
                </p>
              </div>
              <div className="row-buttons">
                <button
                  type="button"
                  className="small-button"
                  aria-label={`use ${set.name}`}
                  disabled={isInUse(set, account)}
                  onClick={() => setFound(set)}
                >
                  use
                </button>
                <button
                  type="button"
                  className="small-button"
                  aria-label={`share ${set.name}`}
                  onClick={() => share(set)}
                >
                  share
                </button>
                <button
                  type="button"
                  className="small-button"
                  aria-label={`remove ${set.name}`}
                  onClick={() => update((state) => removeSet(state, set.name))}
                >
                  remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="split">
        <form className="paste" onSubmit={handleSave}>
          <label htmlFor="set-name">save my rules as</label>
          <div className="paste-row">
            <input
              id="set-name"
              type="text"
              maxLength={24}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" disabled={full || name.trim() === ''}>
              save
            </button>
          </div>
          {full && (
            <p className="fine">you have {MAX_SETS} sets. remove one first.</p>
          )}
          <button type="button" className="link" onClick={() => share(account)}>
            share the rules i use now
          </button>
        </form>
        <form className="paste" onSubmit={handleCode}>
          <label htmlFor="set-code">got a code?</label>
          <div className="paste-row">
            <input
              id="set-code"
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={bad}
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value)
                setBad(false)
              }}
            />
            <button type="submit" disabled={typed.trim() === ''}>
              look
            </button>
          </div>
          {bad && (
            <p className="error" role="alert">
              that is not a koda code, or a part of it is missing.
            </p>
          )}
        </form>
      </div>

      {sharing !== null && (
        <Dialog title="share these rules" onClose={() => setSharing(null)}>
          <p className="dialog-note">
            your friend pastes this on their rules page, and sees every rule
            before using it.
          </p>
          <textarea
            className="setup-code"
            aria-label="code with your rules"
            readOnly
            value={sharing}
            onFocus={(event) => event.target.select()}
          />
          <div className="dialog-actions">
            <button type="button" onClick={() => setSharing(null)}>
              done
            </button>
            <button
              type="button"
              className="primary"
              onClick={() =>
                navigator.clipboard
                  .writeText(sharing)
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false))
              }
            >
              {copied ? 'copied' : 'copy code'}
            </button>
          </div>
        </Dialog>
      )}

      {found && (
        <Dialog title="use these rules?" onClose={() => setFound(null)}>
          <p className="dialog-note">
            they replace the rules of your {mode} account. your never list only
            gets longer.
          </p>
          {lost.length > 0 && (
            <p className="error" role="alert">
              this switches off or loosens {lost.join(', ')}.
            </p>
          )}
          <ul className="rule-words">
            {describeRules(found.rules).map((text) => (
              <li key={text}>{text}</li>
            ))}
            {found.neverBuy.length > 0 && (
              <li>never buy {found.neverBuy.join(', ')}</li>
            )}
          </ul>
          <div className="dialog-actions">
            <button type="button" onClick={() => setFound(null)}>
              never mind
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                updateAccount(mode, (current) => applySetup(current, found))
                setFound(null)
              }}
            >
              use these rules
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}

export default RuleSets
