import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import Dialog from '../components/Dialog'
import type { Follow } from '../types/koda'
import { formatUsd } from '../utils/format'
import { parseAmount } from '../utils/validation'

interface CopyDialogProps {
  follow: Follow
  isNew?: boolean
  onSave: (follow: Follow) => void
  onClose: () => void
}

const SIZES = [25, 50, 100]
const MAX_SIZE_USD = 10_000

const TARGETS = [
  { takeProfitPct: 0, stopLossPct: 50, label: 'only stop at -50%' },
  { takeProfitPct: 50, stopLossPct: 25, label: '+50% or -25%' },
  { takeProfitPct: 100, stopLossPct: 50, label: '+100% or -50%' },
  { takeProfitPct: 0, stopLossPct: 0, label: 'no targets' },
]

function CopyDialog({
  follow,
  isNew = false,
  onSave,
  onClose,
}: CopyDialogProps) {
  const [draft, setDraft] = useState(follow)
  const [name, setName] = useState(follow.name)
  const [size, setSize] = useState(String(follow.sizeUsd))
  const id = useId()

  const parsedSize = parseAmount(size)
  const sizeUsd =
    parsedSize !== null && parsedSize >= 1 && parsedSize <= MAX_SIZE_USD
      ? parsedSize
      : null

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (sizeUsd === null) return
    onSave({ ...draft, sizeUsd, name: name.trim() || follow.name })
    onClose()
  }

  return (
    <Dialog
      title={isNew ? `copy ${follow.name}` : `edit ${follow.name}`}
      onClose={onClose}
    >
      <form className="copy-form" onSubmit={handleSubmit}>
        {!follow.id.startsWith('sample-') && (
          <div className="field">
            <label htmlFor={`${id}-name`}>give them a name</label>
            <input
              id={`${id}-name`}
              type="text"
              maxLength={24}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        )}

        <fieldset>
          <legend>how much per trade?</legend>
          <div className="chips">
            {SIZES.map((amount) => (
              <button
                key={amount}
                type="button"
                aria-pressed={sizeUsd === amount}
                onClick={() => setSize(String(amount))}
              >
                ${amount}
              </button>
            ))}
            <label className="chip-input">
              <span aria-hidden="true">$</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="other amount in dollars"
                aria-invalid={sizeUsd === null}
                value={size}
                onChange={(event) => setSize(event.target.value)}
              />
            </label>
          </div>
          {sizeUsd === null && (
            <p className="error" role="alert">
              enter an amount from $1 to $10,000.
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>when should it sell?</legend>
          <div className="options">
            <label>
              <input
                type="radio"
                name={`${id}-exit`}
                checked={draft.exitMode === 'mirror'}
                onChange={() => setDraft({ ...draft, exitMode: 'mirror' })}
              />
              <span>
                <strong>when they sell</strong>
                you get out right after them.
              </span>
            </label>
            <label>
              <input
                type="radio"
                name={`${id}-exit`}
                checked={draft.exitMode === 'manual'}
                onChange={() => setDraft({ ...draft, exitMode: 'manual' })}
              />
              <span>
                <strong>when i say so</strong>
                trades stay open until you press sell.
              </span>
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>sell early at a target?</legend>
          <div className="chips">
            {TARGETS.map((target) => (
              <button
                key={target.label}
                type="button"
                aria-pressed={
                  draft.takeProfitPct === target.takeProfitPct &&
                  draft.stopLossPct === target.stopLossPct
                }
                onClick={() =>
                  setDraft({
                    ...draft,
                    takeProfitPct: target.takeProfitPct,
                    stopLossPct: target.stopLossPct,
                  })
                }
              >
                {target.label}
              </button>
            ))}
          </div>
          <p className="fine">
            a fast crash can still skip past a stop, so keep trades small.
          </p>
        </fieldset>

        <p className="plan" aria-live="polite">
          {describePlan({ ...draft, name: name.trim() || follow.name }, sizeUsd)}
        </p>

        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={sizeUsd === null}
          >
            {isNew ? 'start copying' : 'save changes'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function describePlan(follow: Follow, sizeUsd: number | null): string {
  const amount = sizeUsd === null ? 'your amount' : formatUsd(sizeUsd)
  const exit =
    follow.exitMode === 'mirror'
      ? 'when they sell, you sell.'
      : 'you decide when to sell.'
  const targets = [
    follow.takeProfitPct > 0 && `up ${follow.takeProfitPct}%`,
    follow.stopLossPct > 0 && `down ${follow.stopLossPct}%`,
  ].filter(Boolean)
  const early =
    targets.length > 0
      ? ` it also sells if a trade is ${targets.join(' or ')}.`
      : ''
  return `when ${follow.name} buys, you buy ${amount}. ${exit}${early}`
}

export default CopyDialog
