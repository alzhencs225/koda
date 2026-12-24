import { useState } from 'react'
import RuleRow from '../components/RuleRow'
import Switch from '../components/Switch'
import {
  checkCoinRules,
  checkRange,
  COIN_RULE_TEXT,
  LIMIT_RULE_TEXT,
  RULE_PRESETS,
} from '../engine/rules'
import { updateAccount } from '../state/store'
import type { Account, Mode, TradeRules } from '../types/koda'

interface RulesTabProps {
  mode: Mode
  account: Account
}

function RulesTab({ mode, account }: RulesTabProps) {
  const [error, setError] = useState<string | null>(null)
  const { rules } = account

  function apply(next: TradeRules) {
    const problem = checkRange(next)
    setError(problem)
    if (!problem) {
      updateAccount(mode, (current) => ({ ...current, rules: next }))
    }
  }

  const buys = account.activity.flatMap((item) => item.facts ?? [])
  const passing = buys.filter(
    (facts) => checkCoinRules(facts, rules).length === 0,
  ).length

  return (
    <>
      <div className="page-head">
        <h1>rules</h1>
        <p>
          tell koda which buys to skip. changes apply to the next trade, and
          rules never stop you from selling.
        </p>
      </div>

      <section>
        <h2>start from a preset</h2>
        <ul className="presets">
          {RULE_PRESETS.map((preset) => {
            const selected =
              JSON.stringify(preset.rules) === JSON.stringify(rules)
            return (
              <li key={preset.name}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => apply(preset.rules)}
                >
                  <strong>{preset.name}</strong>
                  {preset.description}
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="split">
        <section>
          <h2>trades to skip</h2>
          <div className="rows">
            {COIN_RULE_TEXT.map(({ key, ...text }) => (
              <RuleRow
                key={key}
                {...text}
                rule={rules[key]}
                onChange={(rule) => apply({ ...rules, [key]: rule })}
              />
            ))}
            <div className="rule">
              <Switch
                label="skip coins you already hold"
                checked={rules.skipRebuys}
                onChange={(skipRebuys) => apply({ ...rules, skipRebuys })}
              />
              <p>skip coins you already hold</p>
            </div>
          </div>
          {error && (
            <p className="error" role="alert">
              {error} your last change was not saved.
            </p>
          )}
          {buys.length > 0 && (
            <p className="plan">
              {passing} of the last {buys.length}{' '}
              {buys.length === 1 ? 'buy' : 'buys'} you saw would pass the amount
              rules above.
            </p>
          )}
        </section>

        <section>
          <h2>your own limits</h2>
          <div className="rows">
            {LIMIT_RULE_TEXT.map(({ key, ...text }) => (
              <RuleRow
                key={key}
                {...text}
                rule={rules[key]}
                onChange={(rule) => apply({ ...rules, [key]: rule })}
              />
            ))}
          </div>
          <p className="fine">
            liquidity is the money available to trade against. when it is low,
            a coin is hard to sell. total value is also called market cap.
          </p>
        </section>
      </div>
    </>
  )
}

export default RulesTab
