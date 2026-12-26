import { useState } from 'react'
import AmountChips from '../components/AmountChips'
import ConfirmDialog from '../components/ConfirmDialog'
import { gapOf, startOf } from '../engine/account'
import { resetAccount, updateAccount } from '../state/store'
import type { Account } from '../types/koda'
import { formatUsd, percentOf } from '../utils/format'
import { parseAmount } from '../utils/validation'

const STARTS = [100, 1_000, 10_000]
const GAPS = [0.5, 1, 3, 5]
const MIN_START = 10
const MAX_START = 1_000_000

/** How much pretend money you get, and how hard practice is. */
function PracticeSettings({ account }: { account: Account }) {
  const [typed, setTyped] = useState(String(startOf(account)))
  const [confirming, setConfirming] = useState(false)
  const amount = parseAmount(typed)
  const startUsd =
    amount !== null && amount >= MIN_START && amount <= MAX_START ? amount : null
  const gapPct = percentOf(gapOf(account))

  return (
    <>
      <p id="gap-label">
        a copy always lands late. each buy costs this much extra, and each sale
        returns this much less.
      </p>
      <div className="chips small" role="group" aria-labelledby="gap-label">
        {GAPS.map((percent) => (
          <button
            key={percent}
            type="button"
            aria-pressed={gapPct === percent}
            onClick={() =>
              updateAccount('practice', (current) => ({
                ...current,
                gapPct: percent,
              }))
            }
          >
            {percent}%
          </button>
        ))}
      </div>
      <p className="fine">
        1% is normal. small coins can cost much more, so 3% or 5% is a harder
        test. it also changes what your open trades sell for. on top of this,
        koda counts how much your own trade moves the price of a small coin.
        network fees are not included.
      </p>

      <p>start over with a different amount of pretend money.</p>
      <AmountChips
        unit="$"
        label="amount to start with"
        options={STARTS}
        value={typed}
        invalid={startUsd === null}
        onChange={setTyped}
      />
      {startUsd === null && (
        <p className="error" role="alert">
          enter $10 to $1,000,000.
        </p>
      )}
      <button
        type="button"
        disabled={startUsd === null}
        onClick={() => setConfirming(true)}
      >
        start practice over{startUsd !== null && ` with ${formatUsd(startUsd)}`}
      </button>

      {confirming && startUsd !== null && (
        <ConfirmDialog
          title="start practice over?"
          confirmLabel="start over"
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            resetAccount('practice', startUsd)
            location.hash = '#/app'
          }}
        >
          <p>
            this removes the traders, rules, trades and history of your practice
            account. your saved rule sets stay. it cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default PracticeSettings
