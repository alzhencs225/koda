import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import AmountChips from '../components/AmountChips'
import Dialog from '../components/Dialog'
import TargetPicker from '../components/TargetPicker'
import type { Follow, Mode, SizeMode } from '../types/koda'
import { parseAmount } from '../utils/validation'
import { describeSize } from './describeSize'

interface CopyDialogProps {
  mode: Mode
  follow: Follow
  isNew?: boolean
  onSave: (follow: Follow) => void
  onClose: () => void
}

const SIZE_MODES: { mode: SizeMode; label: string }[] = [
  { mode: 'fixed', label: 'same every time' },
  { mode: 'balance', label: 'share of my money' },
  { mode: 'match', label: 'share of their buy' },
]
const SIZES = [25, 50, 100]
const PERCENTS = [2, 5, 10]
const MAX_SIZE_USD = 10_000

function CopyDialog({
  mode,
  follow,
  isNew = false,
  onSave,
  onClose,
}: CopyDialogProps) {
  const [draft, setDraft] = useState(follow)
  const [name, setName] = useState(follow.name)
  const [size, setSize] = useState(String(follow.sizeUsd))
  const [targetsOk, setTargetsOk] = useState(true)
  const [percent, setPercent] = useState(String(follow.sizePct))
  const id = useId()

  const usesUsd = draft.sizeMode !== 'balance'
  const usesPercent = draft.sizeMode !== 'fixed'
  const sizeUsd = usesUsd ? within(size, MAX_SIZE_USD) : follow.sizeUsd
  const sizePct = usesPercent ? within(percent, 100) : follow.sizePct
  const plan =
    sizeUsd === null || sizePct === null || !targetsOk
      ? null
      : { ...draft, sizeUsd, sizePct, name: name.trim() || follow.name }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!plan) return
    onSave(plan)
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
          <div className="chips small" role="group" aria-label="how to size">
            {SIZE_MODES.map(({ mode: sizeMode, label }) => (
              <button
                key={sizeMode}
                type="button"
                aria-pressed={draft.sizeMode === sizeMode}
                onClick={() => setDraft({ ...draft, sizeMode })}
              >
                {label}
              </button>
            ))}
          </div>
          {usesPercent && (
            <AmountChips
              unit="%"
              label="percent"
              options={PERCENTS}
              value={percent}
              invalid={sizePct === null}
              onChange={setPercent}
            />
          )}
          {usesPercent && usesUsd && <p>but never more than</p>}
          {usesUsd && (
            <AmountChips
              unit="$"
              label="amount in dollars"
              options={SIZES}
              value={size}
              invalid={sizeUsd === null}
              onChange={setSize}
            />
          )}
          {(sizeUsd === null || sizePct === null) && (
            <p className="error" role="alert">
              enter {sizePct === null ? '1% to 100%' : '$1 to $10,000'}.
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
                {mode === 'live'
                  ? 'you sell all of it as soon as they sell some.'
                  : 'if they sell half, you sell half.'}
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
          <TargetPicker
            start={follow}
            wholeOnly={mode === 'live'}
            onChange={(next) => {
              setTargetsOk(next !== null)
              if (next) setDraft((current) => ({ ...current, ...next }))
            }}
          />
          <p className="fine">
            a fast crash can still skip past a stop, so keep trades small.
          </p>
        </fieldset>

        <p className="plan" aria-live="polite">
          {plan
            ? describePlan(plan)
            : 'fix the number in red to see your plan.'}
        </p>

        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            cancel
          </button>
          <button type="submit" className="primary" disabled={!plan}>
            {isNew ? 'start copying' : 'save changes'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** The typed number, or null unless it is from 1 to the maximum. */
function within(text: string, max: number): number | null {
  const amount = parseAmount(text)
  return amount !== null && amount >= 1 && amount <= max ? amount : null
}

function describePlan(follow: Follow): string {
  const exit =
    follow.exitMode === 'mirror'
      ? 'when they sell, you sell.'
      : 'you decide when to sell.'
  const targets = [
    follow.takeProfitPct > 0 &&
      `up ${follow.takeProfitPct}%${follow.sellHalf ? ' (half of it)' : ''}`,
    follow.stopLossPct > 0 && `down ${follow.stopLossPct}%`,
    follow.trailPct && `${follow.trailPct}% below its highest price`,
    follow.maxMinutes && `open for ${follow.maxMinutes} minutes`,
  ].filter(Boolean)
  const early =
    targets.length > 0
      ? ` it also sells if a trade is ${targets.join(' or ')}.`
      : ''
  return `when ${follow.name} buys, you spend ${describeSize(follow)}. ${exit}${early}`
}

export default CopyDialog
