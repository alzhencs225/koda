import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import Dialog from '../components/Dialog'
import type { Follow, SizeMode } from '../types/koda'
import { parseAmount } from '../utils/validation'
import { describeSize } from './describeSize'

interface CopyDialogProps {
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
  const [percent, setPercent] = useState(String(follow.sizePct))
  const id = useId()

  const usesUsd = draft.sizeMode !== 'balance'
  const usesPercent = draft.sizeMode !== 'fixed'
  const sizeUsd = usesUsd ? within(size, MAX_SIZE_USD) : follow.sizeUsd
  const sizePct = usesPercent ? within(percent, 100) : follow.sizePct
  const plan =
    sizeUsd === null || sizePct === null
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
            {SIZE_MODES.map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                aria-pressed={draft.sizeMode === mode}
                onClick={() => setDraft({ ...draft, sizeMode: mode })}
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
          {!plan && (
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
          {plan ? describePlan(plan) : 'pick an amount to see your plan.'}
        </p>

        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={!plan}
          >
            {isNew ? 'start copying' : 'save changes'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

interface AmountChipsProps {
  unit: '$' | '%'
  label: string
  options: number[]
  value: string
  invalid: boolean
  onChange: (value: string) => void
}

/** A few common amounts, plus a box for any other. */
function AmountChips({
  unit,
  label,
  options,
  value,
  invalid,
  onChange,
}: AmountChipsProps) {
  return (
    <div className="chips">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={parseAmount(value) === option}
          onClick={() => onChange(String(option))}
        >
          {unit === '$' ? `$${option}` : `${option}%`}
        </button>
      ))}
      <label className="chip-input">
        {unit === '$' && <span aria-hidden="true">$</span>}
        <input
          type="text"
          inputMode="decimal"
          aria-label={`other ${label}`}
          aria-invalid={invalid}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit === '%' && <span aria-hidden="true">%</span>}
      </label>
    </div>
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
    follow.takeProfitPct > 0 && `up ${follow.takeProfitPct}%`,
    follow.stopLossPct > 0 && `down ${follow.stopLossPct}%`,
  ].filter(Boolean)
  const early =
    targets.length > 0
      ? ` it also sells if a trade is ${targets.join(' or ')}.`
      : ''
  return `when ${follow.name} buys, you spend ${describeSize(follow)}. ${exit}${early}`
}

export default CopyDialog
