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

/** One run of the demo, and how many different ones to choose from. */
const RUN_STEPS = 60
const WARM_UP_STEPS = 12
const RUNS = 40

function startAt(tick: number): Account {
  let account = { ...createAccount(), tick }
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
  return account
}

function play(account: Account, steps: number): Account {
  const now = new Date().toISOString()
  let current = account
  for (let i = 0; i < steps; i += 1) current = practiceStep(current, now)
  return current
}

/** Where a run ends, minus its deepest fall on the way. */
function scoreOf({ history }: Account): number {
  let top = 0
  let fall = 0
  for (const { valueUsd } of history) {
    top = Math.max(top, valueUsd)
    fall = Math.max(fall, top - valueUsd)
  }
  return history[history.length - 1].valueUsd - fall
}

/**
 * Plays a few runs ahead of time and shows the best one. The page says that it
 * is a good run, so keep the two together.
 */
function startDemo(): Account {
  const starts = Array.from({ length: RUNS }, (_, run) => startAt(run * 119))
  const scores = starts.map((start) => scoreOf(play(start, RUN_STEPS)))
  return play(starts[scores.indexOf(Math.max(...scores))], WARM_UP_STEPS)
}

/** The real practice engine, running on its own while it is on screen. */
function LiveDemo() {
  const ref = useRef<HTMLDivElement>(null)
  const visible = useOnScreen(ref)
  const [first] = useState(startDemo)
  const [account, setAccount] = useState(first)
  const value = useGlide(totalValue(account))

  useEffect(() => {
    if (!visible) return
    const timer = setInterval(
      () =>
        setAccount((current) =>
          current.tick - first.tick < RUN_STEPS - WARM_UP_STEPS
            ? practiceStep(current, new Date().toISOString())
            : first,
        ),
      STEP_MS,
    )
    return () => clearInterval(timer)
  }, [visible, first])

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
