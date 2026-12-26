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
/** One week. */
const MAX_MINUTES = 10_080

interface TargetPickerProps {
  start: Targets
  /** Real trades are always sold as a whole. */
  wholeOnly?: boolean
  /** Null while a number does not make sense. */
  onChange: (targets: Targets | null) => void
}

/** Common targets, or any two numbers. An empty box means off. */
function TargetPicker({
  start,
  wholeOnly = false,
  onChange,
}: TargetPickerProps) {
  const [profit, setProfit] = useState(show(start.takeProfitPct))
  const [loss, setLoss] = useState(show(start.stopLossPct))
  const [trail, setTrail] = useState(show(start.trailPct ?? 0))
  const [sellHalf, setSellHalf] = useState(start.sellHalf ?? false)
  const takeProfitPct = read(profit, MAX_PROFIT)
  const stopLossPct = read(loss, MAX_LOSS)
  const [time, setTime] = useState(show(start.maxMinutes ?? 0))
  const trailPct = read(trail, MAX_LOSS)
  const maxMinutes = read(time, MAX_MINUTES)
  const [safe, setSafe] = useState(show(start.breakEvenPct ?? 0))
  const breakEvenPct = read(safe, MAX_PROFIT)
  const [rest, setRest] = useState(show(start.restProfitPct ?? 0))
  const asksHalf = !wholeOnly && takeProfitPct !== 0
  const restProblem =
    asksHalf && sellHalf && !isRestOk(read(rest, MAX_PROFIT), takeProfitPct)

  function change(next: {
    profit?: string
    loss?: string
    trail?: string
    time?: string
    safe?: string
    rest?: string
    half?: boolean
  }) {
    const typed = { profit, loss, trail, time, safe, rest, half: sellHalf, ...next }
    setProfit(typed.profit)
    setLoss(typed.loss)
    setTrail(typed.trail)
    setTime(typed.time)
    setSafe(typed.safe)
    setRest(typed.rest)
    setSellHalf(typed.half)
    const up = read(typed.profit, MAX_PROFIT)
    const down = read(typed.loss, MAX_LOSS)
    const behind = read(typed.trail, MAX_LOSS)
    const minutes = read(typed.time, MAX_MINUTES)
    const even = read(typed.safe, MAX_PROFIT)
    const halves = typed.half && !wholeOnly && up !== 0
    const second = halves ? read(typed.rest, MAX_PROFIT) : 0
    onChange(
      up === null ||
        down === null ||
        behind === null ||
        minutes === null ||
        even === null ||
        second === null ||
        !isRestOk(second, up)
        ? null
        : {
            takeProfitPct: up,
            stopLossPct: down,
            trailPct: behind,
            maxMinutes: minutes,
            breakEvenPct: even,
            sellHalf: typed.half && !wholeOnly,
            restProfitPct: second,
          },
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
              change({
                profit: show(preset.takeProfitPct),
                loss: show(preset.stopLossPct),
              })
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
              onChange={(event) => change({ profit: event.target.value })}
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
              onChange={(event) => change({ loss: event.target.value })}
            />
            <span aria-hidden="true">%</span>
          </span>
        </label>
        <label>
          follow the price up, sell after a fall of
          <span className="chip-input">
            <span aria-hidden="true">−</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="off"
              aria-label="trailing stop in percent, empty for off"
              aria-invalid={trailPct === null}
              value={trail}
              onChange={(event) => change({ trail: event.target.value })}
            />
            <span aria-hidden="true">%</span>
          </span>
        </label>
        <label>
          never let it become a loss once it was up
          <span className="chip-input">
            <span aria-hidden="true">+</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="off"
              aria-label="protect a gain from this percent, empty for off"
              aria-invalid={breakEvenPct === null}
              value={safe}
              onChange={(event) => change({ safe: event.target.value })}
            />
            <span aria-hidden="true">%</span>
          </span>
        </label>
        <label>
          sell after this many minutes
          <span className="chip-input">
            <input
              type="text"
              inputMode="numeric"
              placeholder="off"
              aria-label="time limit in minutes, empty for off"
              aria-invalid={maxMinutes === null}
              value={time}
              onChange={(event) => change({ time: event.target.value })}
            />
          </span>
        </label>
      </div>
      {asksHalf && (
        <label className="agree-line">
          <input
            type="checkbox"
            checked={sellHalf}
            onChange={(event) => change({ half: event.target.checked })}
          />
          <span>
            sell only half at the take profit. the rest keeps running, and is
            sold if it falls back to what you paid.
          </span>
        </label>
      )}
      {asksHalf && sellHalf && (
        <div className="target-inputs">
          <label>
            sell the rest at
            <span className="chip-input">
              <span aria-hidden="true">+</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="off"
                aria-label="sell the rest at this percent, empty for off"
                aria-invalid={restProblem}
                value={rest}
                onChange={(event) => change({ rest: event.target.value })}
              />
              <span aria-hidden="true">%</span>
            </span>
          </label>
        </div>
      )}
      {restProblem && (
        <p className="error" role="alert">
          the rest has to be sold higher than the first half, up to 10,000%, or
          empty for off.
        </p>
      )}
      {[takeProfitPct, stopLossPct, trailPct, breakEvenPct, maxMinutes].includes(
        null,
      ) && (
        <p className="error" role="alert">
          {takeProfitPct === null
            ? 'take profit goes from 1% to 10,000%, or empty for off.'
            : stopLossPct === null
              ? 'stop loss goes from 1% to 99%, or empty for off.'
              : trailPct === null
                ? 'a fall goes from 1% to 99%, or empty for off.'
                : breakEvenPct === null
                  ? 'a gain to protect goes from 1% to 10,000%, or empty for off.'
                  : 'a time limit goes from 1 to 10,080 minutes, or empty for off.'}
        </p>
      )}
    </>
  )
}

/** The second half has to wait for a better price than the first. */
const isRestOk = (rest: number | null, first: number | null) =>
  rest === 0 || (rest !== null && first !== null && rest > first)

const show = (percent: number) => (percent === 0 ? '' : String(percent))

function read(text: string, max: number): number | null {
  if (text.trim() === '') return 0
  const amount = parseAmount(text)
  if (amount === 0) return 0
  return amount !== null && amount >= 1 && amount <= max ? amount : null
}

export default TargetPicker
