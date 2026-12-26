import { useState } from 'react'
import { lookBack, skippedCoins } from '../engine/skips'
import type { SkipLook, SkipResult } from '../engine/skips'
import { fetchQuotes } from '../live/services'
import type { ActivityItem } from '../types/koda'
import { formatSignedPercent, toneOf } from '../utils/format'

const SHOWN = 6

function SkipRow({ result }: { result: SkipResult }) {
  return (
    <li>
      <span>{result.topic ?? 'all together'}</span>
      <span>
        {result.higher} of {result.coins} higher
      </span>
      <b className={toneOf(result.middlePct)}>
        {formatSignedPercent(result.middlePct)}
      </b>
    </li>
  )
}

/** Asks what the coins cost now that your rules kept you out of. */
function SkipCheck({ activity }: { activity: ActivityItem[] }) {
  const [look, setLook] = useState<SkipLook | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'empty'>('idle')
  const coins = skippedCoins(activity)
  if (coins.length === 0) return null

  async function check() {
    setState('busy')
    try {
      const quotes = await fetchQuotes(coins.map((coin) => coin.coinId))
      const next = lookBack(coins, quotes)
      setLook(next)
      setState(next ? 'idle' : 'empty')
    } catch {
      setState('failed')
    }
  }

  return (
    <div className="skip-check">
      <h3>what did those coins do after that?</h3>
      {look && (
        <>
          <ul className="rows plan-list" aria-label="what skipped coins did">
            <SkipRow result={look.all} />
            {look.byRule.slice(0, SHOWN).map((result) => (
              <SkipRow key={result.topic} result={result} />
            ))}
          </ul>
          <p className="fine">
            the middle coin of each rule, bought when koda skipped it and sold
            now, with a 1% worse price each way.
            {look.unknown > 0 &&
              ` ${look.unknown} more ${look.unknown === 1 ? 'has' : 'have'} no price now, and many of those are dead.`}{' '}
            it does not count when they sold, or your targets.
          </p>
        </>
      )}
      {state === 'failed' && (
        <p className="error" role="alert">
          the price service is busy. try again in a moment.
        </p>
      )}
      {state === 'empty' && (
        <p className="fine" role="status">
          none of those coins has a price now. many of them are probably dead.
        </p>
      )}
      <button
        type="button"
        className="small-button"
        disabled={state === 'busy'}
        onClick={check}
      >
        {state === 'busy'
          ? 'looking'
          : look
            ? 'look again'
            : `look at ${coins.length} skipped ${coins.length === 1 ? 'coin' : 'coins'}`}
      </button>
    </div>
  )
}

export default SkipCheck
