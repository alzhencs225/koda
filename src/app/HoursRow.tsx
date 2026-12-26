import Switch from '../components/Switch'
import { showHour } from '../engine/rules'
import type { HoursRule } from '../types/koda'

const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

interface HoursRowProps {
  rule: HoursRule
  onChange: (rule: HoursRule) => void
}

/** The hours koda may buy in, as one sentence. */
function HoursRow({ rule, onChange }: HoursRowProps) {
  const pick = (name: 'from' | 'to', label: string) => (
    <select
      className="hour"
      aria-label={label}
      value={rule[name]}
      onChange={(event) =>
        onChange({ ...rule, on: true, [name]: Number(event.target.value) })
      }
    >
      {HOURS.map((hour) => (
        <option key={hour} value={hour}>
          {showHour(hour)}
        </option>
      ))}
    </select>
  )
  return (
    <div className={rule.on ? 'rule' : 'rule off'}>
      <Switch
        label={`only buy from ${showHour(rule.from)} to ${showHour(rule.to)}`}
        checked={rule.on}
        onChange={(on) => onChange({ ...rule, on })}
      />
      <p>
        only buy from {pick('from', 'first hour')} to {pick('to', 'last hour')},
        on your clock
      </p>
    </div>
  )
}

export default HoursRow
