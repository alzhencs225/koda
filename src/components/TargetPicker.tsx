import { useState } from 'react'
import type { Targets } from '../types/koda'
import { parseAmount } from '../utils/validation'

const PRESETS = [
  { takeProfitPct: 0, stopLossPct: 50, label: 'only stop at -50%' },
  { takeProfitPct: 50, stopLossPct: 25, label: '+50% or -25%' },
  { takeProfitPct: 100, stopLossPct: 50, label: '+100% or -50%' },
  { takeProfitPct: 0, stopLossPct: 0, label: 'no targets' },
]
const MAX_PROFIT = 10_000
/** A price cannot fall 100%, so a stop there would never be reached. */
const MAX_LOSS = 99

interface TargetPickerProps {
  start: Targets
  /** Null while a number does not make sense. */
  onChange: (targets: Targets | null) => void
}

/** Common targets, or any two numbers. An empty box means off. */
function TargetPicker({ start, onChange }: TargetPickerProps) {
  const [profit, setProfit] = useState(show(start.takeProfitPct))
  const [loss, setLoss] = useState(show(start.stopLossPct))
  const takeProfitPct = read(profit, MAX_PROFIT)
  const stopLossPct = read(loss, MAX_LOSS)

  function change(nextProfit: string, nextLoss: string) {
    setProfit(nextProfit)
    setLoss(nextLoss)
    const up = read(nextProfit, MAX_PROFIT)
    const down = read(nextLoss, MAX_LOSS)
    onChange(
      up === null || down === null
        ? null
        : { takeProfitPct: up, stopLossPct: down },
    )
  }

  return (
    <>
      <div className="chips small">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            aria-pressed={
              takeProfitPct === preset.takeProfitPct &&
              stopLossPct === preset.stopLossPct
            }
            onClick={() =>
              change(show(preset.takeProfitPct), show(preset.stopLossPct))
            }
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="target-inputs">
        <label>
          take profit at
          <span className="chip-input">
            <span aria-hidden="true">+</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="off"
              aria-label="take profit in percent, empty for off"
              aria-invalid={takeProfitPct === null}
              value={profit}
              onChange={(event) => change(event.target.value, loss)}
            />
            <span aria-hidden="true">%</span>
          </span>
        </label>
        <label>
          stop loss at
          <span className="chip-input">
            <span aria-hidden="true">−</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="off"
              aria-label="stop loss in percent, empty for off"
              aria-invalid={stopLossPct === null}
              value={loss}
              onChange={(event) => change(profit, event.target.value)}
            />
            <span aria-hidden="true">%</span>
          </span>
        </label>
      </div>
      {(takeProfitPct === null || stopLossPct === null) && (
        <p className="error" role="alert">
          {takeProfitPct === null
            ? 'take profit goes from 1% to 10,000%, or empty for off.'
            : 'stop loss goes from 1% to 99%, or empty for off.'}
        </p>
      )}
    </>
  )
}

const show = (percent: number) => (percent === 0 ? '' : String(percent))

function read(text: string, max: number): number | null {
  if (text.trim() === '') return 0
  const amount = parseAmount(text)
  if (amount === 0) return 0
  return amount !== null && amount >= 1 && amount <= max ? amount : null
}

export default TargetPicker
