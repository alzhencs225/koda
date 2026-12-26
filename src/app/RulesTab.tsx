import HoursRow from './HoursRow'
import NeverBuy from './NeverBuy'
import RuleSets from './RuleSets'
import { useState } from 'react'
import RuleRow from '../components/RuleRow'
import Switch from '../components/Switch'
import {
  AGREE_RULE_TEXT,
  checkCoinRules,
  checkRange,
  COIN_RULE_TEXT,
  LIMIT_RULE_TEXT,
  RULE_PRESETS,
  sameRules,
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

  const active = account.follows.filter((follow) => follow.active).length
  const waitsForever =
    rules.minTraders.on && active > 0 && active < rules.minTraders.amount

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
            const selected = sameRules(preset.rules, rules)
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
            <RuleRow
              before={AGREE_RULE_TEXT.before}
              after={AGREE_RULE_TEXT.after}
              unit={AGREE_RULE_TEXT.unit}
              rule={rules.minTraders}
              onChange={(minTraders) => apply({ ...rules, minTraders })}
            />
            <div className="rule">
              <Switch
                label="skip coins you already hold"
                checked={rules.skipRebuys}
                onChange={(skipRebuys) => apply({ ...rules, skipRebuys })}
              />
              <p>skip coins you already hold</p>
            </div>
            <div className="rule">
              <Switch
                label="skip coins whose maker can freeze or create them"
                checked={rules.skipUnsafe}
                onChange={(skipUnsafe) => apply({ ...rules, skipUnsafe })}
              />
              <p>skip coins whose maker can freeze them or create more</p>
            </div>
          </div>
          {waitsForever && (
            <p className="error" role="status">
              you copy {active} active {active === 1 ? 'trader' : 'traders'}, so{' '}
              {rules.minTraders.amount} can never agree. add more traders or
              lower the number.
            </p>
          )}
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
            <HoursRow
              rule={rules.hours}
              onChange={(hours) => apply({ ...rules, hours })}
            />
          </div>
          <p className="fine">
            liquidity is the money available to trade against. when it is low,
            a coin is hard to sell. total value is also called market cap.
          </p>
        </section>
      </div>

      <RuleSets mode={mode} account={account} />

      <NeverBuy mode={mode} coins={account.neverBuy} />
    </>
  )
}

export default RulesTab
