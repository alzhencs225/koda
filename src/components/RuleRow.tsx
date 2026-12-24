import { useState } from 'react'
import type { AmountRule } from '../types/koda'
import { parseAmount } from '../utils/validation'
import Switch from './Switch'

interface RuleRowProps {
  before: string
  after: string
  rule: AmountRule
  onChange: (rule: AmountRule) => void
}

const toText = (amount: number) => amount.toLocaleString('en-US')

/** One rule as a sentence, with a switch and an amount you can edit. */
function RuleRow({ before, after, rule, onChange }: RuleRowProps) {
  // Holds what is being typed. Null means "show the saved amount".
  const [typed, setTyped] = useState<string | null>(null)
  const sentence = `${before} $${toText(rule.amountUsd)} ${after}`.trim()
  const invalid = typed !== null && parseAmount(typed) === null

  function finish() {
    const amountUsd = typed === null ? null : parseAmount(typed)
    setTyped(null)
    if (amountUsd !== null && amountUsd !== rule.amountUsd) {
      onChange({ on: true, amountUsd })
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
          <span aria-hidden="true">$</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${before} this many dollars ${after}`.trim()}
            aria-invalid={invalid}
            size={Math.max(3, (typed ?? toText(rule.amountUsd)).length)}
            value={typed ?? toText(rule.amountUsd)}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={finish}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
          />
        </span>{' '}
        {after}
        {invalid && <span className="error"> numbers only</span>}
      </p>
    </div>
  )
}

export default RuleRow
