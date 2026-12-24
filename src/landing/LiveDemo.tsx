import { useEffect, useRef, useState } from 'react'
import ValueChart from '../app/ValueChart'
import {
  createAccount,
  saveFollow,
  STARTING_CASH_USD,
  totalValue,
} from '../engine/account'
import { practiceStep } from '../engine/practice'
import { SAMPLE_TRADERS } from '../engine/sampleData'
import type { Account } from '../types/koda'
import { formatUsd } from '../utils/format'
import { useGlide, useOnScreen } from '../utils/motion'

const STEP_MS = 1_500
const WORDS = { copied: 'bought', sold: 'sold', skipped: 'skipped' }

function startDemo(): Account {
  let account = createAccount()
  for (const { id, name } of SAMPLE_TRADERS) {
    account = saveFollow(account, {
      id,
      name,
      active: true,
      sizeMode: 'fixed',
      sizeUsd: 50,
      sizePct: 5,
      exitMode: 'mirror',
      takeProfitPct: 0,
      stopLossPct: 50,
    })
  }
  const now = new Date().toISOString()
  for (let i = 0; i < 12; i += 1) account = practiceStep(account, now)
  return account
}

/** The real practice engine, running on its own while it is on screen. */
function LiveDemo() {
  const ref = useRef<HTMLDivElement>(null)
  const visible = useOnScreen(ref)
  const [account, setAccount] = useState(startDemo)
  const value = useGlide(totalValue(account))

  useEffect(() => {
    if (!visible) return
    const timer = setInterval(
      () =>
        setAccount((current) =>
          practiceStep(current, new Date().toISOString()),
        ),
      STEP_MS,
    )
    return () => clearInterval(timer)
  }, [visible])

  return (
    <div ref={ref} className="demo-window">
      <div className="demo-value">
        <p>practice cash</p>
        <strong>{formatUsd(value)}</strong>
        <ValueChart points={account.history} start={STARTING_CASH_USD} />
      </div>
      <ol className="demo-feed">
        {account.activity.slice(0, 5).map((item) => (
          <li key={item.id} className={item.outcome}>
            <strong>
              {WORDS[item.outcome]} {item.symbol}
            </strong>
            <span>{item.reasons[0].text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default LiveDemo
