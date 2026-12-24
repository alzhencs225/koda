import { parseAmount } from '../utils/validation'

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

export default AmountChips
