import { useState } from 'react'
import RuleRow from '../components/RuleRow'
import { checkCoinRules, COIN_RULE_TEXT, DEFAULT_RULES } from '../engine/rules'
import { SAMPLE_COINS } from '../engine/sampleData'
import { formatCompactUsd } from '../utils/format'

const BUYS = [
  { symbol: 'biscuit', traderBuyUsd: 400, chasePct: 4 },
  { symbol: 'pickle', traderBuyUsd: 250, chasePct: 9 },
  { symbol: 'turnip', traderBuyUsd: 90, chasePct: 3 },
  { symbol: 'waffle', traderBuyUsd: 1_200, chasePct: 34 },
  { symbol: 'mochi', traderBuyUsd: 300, chasePct: 2 },
].map(({ symbol, traderBuyUsd, chasePct }) => {
  const coin = SAMPLE_COINS.find((item) => item.symbol === symbol)!
  return {
    symbol,
    facts: {
      liquidityUsd: coin.liquidityUsd,
      marketCapUsd: coin.marketCapUsd,
      traderBuyUsd,
      chasePct,
    },
  }
})

/** Uses the same rule check as the app, so the demo cannot drift from it. */
function RulesDemo() {
  const [rules, setRules] = useState(DEFAULT_RULES)

  return (
    <>
      <div>
        <h2>you set the rules. koda sticks to them.</h2>
        <p>
          copying someone does not mean copying everything. flip a rule or
          change a number and watch what gets through.
        </p>
        <div className="rows">
          {COIN_RULE_TEXT.map(({ key, ...text }) => (
            <RuleRow
              key={key}
              {...text}
              rule={rules[key]}
              onChange={(rule) => setRules({ ...rules, [key]: rule })}
            />
          ))}
        </div>
      </div>

      <ul className="demo-buys" aria-label="example buys">
        {BUYS.map(({ symbol, facts }) => {
          const reasons = checkCoinRules(facts, rules)
          const copied = reasons.length === 0
          return (
            <li key={symbol} className={copied ? 'copied' : undefined}>
              <div>
                <strong>{symbol}</strong>
                <p>
                  {copied
                    ? `they spent ${formatCompactUsd(facts.traderBuyUsd)}`
                    : reasons.map((reason) => reason.text).join('. ')}
                </p>
              </div>
              <span>{copied ? 'copied' : 'skipped'}</span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

export default RulesDemo
