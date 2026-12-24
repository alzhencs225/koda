import { useState } from 'react'
import type { AmountRule } from '../types/koda'
import type { RuleUnit } from '../engine/rules'
import { parseAmount } from '../utils/validation'
import Switch from './Switch'

interface RuleRowProps {
  before: string
  after: string
  unit?: RuleUnit
  rule: AmountRule
  onChange: (rule: AmountRule) => void
}

const toText = (amount: number) => amount.toLocaleString('en-US')
const UNIT_NAMES = { $: 'dollars', '%': 'percent', '': '' }

/** One rule as a sentence, with a switch and an amount you can edit. */
function RuleRow({
  before,
  after,
  unit = '$',
  rule,
  onChange,
}: RuleRowProps) {
  // Holds what is being typed. Null means "show the saved amount".
  const [typed, setTyped] = useState<string | null>(null)
  const shown = toText(rule.amount)
  const amountText = unit === '$' ? `$${shown}` : `${shown}${unit}`
  const sentence = `${before} ${amountText} ${after}`.trim()
  const invalid = typed !== null && parseAmount(typed) === null

  function finish() {
    const amount = typed === null ? null : parseAmount(typed)
    setTyped(null)
    if (amount !== null && amount !== rule.amount) {
      onChange({ on: true, amount })
    }
  }

  return (
    <div className={rule.on ? 'rule' : 'rule off'}>
      <Switch
        label={sentence}
        checked={rule.on}
        onChange={(on) => onChange({ ...rule, on })}
      />
      <p>
        {before}{' '}
        <span className="money">
          {unit === '$' && <span aria-hidden="true">$</span>}
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${before} how many ${UNIT_NAMES[unit]} ${after}`.trim()}
            aria-invalid={invalid}
            size={Math.max(unit === '$' ? 3 : 1, (typed ?? shown).length)}
            value={typed ?? shown}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={finish}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
          />
          {unit === '%' && <span aria-hidden="true">%</span>}
        </span>{' '}
        {after}
        {invalid && <span className="error"> numbers only</span>}
      </p>
    </div>
  )
}

export default RuleRow
