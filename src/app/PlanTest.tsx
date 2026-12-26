import { useEffect, useMemo, useState } from 'react'
import TargetPicker from '../components/TargetPicker'
import { saveFollow } from '../engine/account'
import { PLANS, testPlan } from '../engine/replay'
import type { PastRound, PlanResult, TradePath } from '../engine/replay'
import { loadPast, MOST_ROUNDS } from '../live/pastRounds'
import { REPORT_SIZE_USD } from '../live/peekWallet'
import { updateAccount, useKoda } from '../state/store'
import type { Targets } from '../types/koda'
import { formatSignedUsd, toneOf } from '../utils/format'
import { choosePlan } from './chosenPlan'
import { describeTargets } from './describeTargets'

const FIRST_TRY: Targets = { takeProfitPct: 100, stopLossPct: 30 }
/** With fewer trades, one of them decides everything. */
const FEW = 5

interface PlanRowProps {
  label: string
  result: PlanResult
  picked: boolean
  /** Missing when there is nobody to use the plan for. */
  onPick?: () => void
}

function PlanRow({ label, result, picked, onPick }: PlanRowProps) {
  return (
    <li>
      <span>{label}</span>
      <span>
        {result.won} of {result.each.length} won
      </span>
      <b className={toneOf(result.totalUsd)}>
        {formatSignedUsd(result.totalUsd)}
      </b>
      {onPick && (
        <button
          type="button"
          className="small-button"
          aria-label={`${picked ? 'picked' : 'use'} this plan: ${label}`}
          aria-pressed={picked}
          onClick={onPick}
        >
          {picked ? 'picked' : 'use'}
        </button>
      )}
    </li>
  )
}

function PlanResults({
  wallet,
  yours,
  past,
}: Omit<PlanTestProps, 'rounds'> & { past: PastRound[] }) {
  const { mode, practice, live } = useKoda().state
  const known = (mode === 'live' ? live : practice).follows.find(
    (follow) => follow.id === wallet,
  )
  const [own, setOwn] = useState<Targets | null>(FIRST_TRY)
  const [picked, setPicked] = useState<string | null>(null)
  const results = useMemo(
    () => PLANS.map(({ targets }) => testPlan(past, targets, REPORT_SIZE_USD)),
    [past],
  )
  const ownResult = useMemo(
    () => own && testPlan(past, own, REPORT_SIZE_USD),
    [past, own],
  )

  const same = results.every((item) => item.totalUsd === results[0].totalUsd)

  function pick(id: string, targets: Targets) {
    if (!wallet) return
    // Every target is named, so an old one does not stay behind.
    const plan: Targets = {
      trailPct: 0,
      maxMinutes: 0,
      breakEvenPct: 0,
      restProfitPct: 0,
      ...targets,
      sellHalf: mode === 'practice' && (targets.sellHalf ?? false),
    }
    setPicked(id)
    choosePlan(wallet, plan)
    if (known) {
      updateAccount(mode, (account) => {
        const now = account.follows.find((follow) => follow.id === wallet)
        return now ? saveFollow(account, { ...now, ...plan }) : account
      })
    }
  }

  return (
    <>
      <ul className="rows plan-list" aria-label="selling plans">
        {PLANS.map(({ label, targets }, index) => (
          <PlanRow
            key={label}
            label={yours && index === 0 ? 'how you sold them' : label}
            result={results[index]}
            picked={picked === label}
            onPick={wallet ? () => pick(label, targets) : undefined}
          />
        ))}
        {own && ownResult && (
          <PlanRow
            label={`your own: ${describeTargets(own) || 'no targets'}`}
            result={ownResult}
            picked={picked === 'own'}
            onPick={wallet ? () => pick('own', own) : undefined}
          />
        )}
      </ul>
      {same && (
        <p className="fine">
          no trade reached any of these targets before{' '}
          {yours ? 'it was sold' : 'they sold'}, so the plans change nothing
          here.
        </p>
      )}
      {picked && (
        <p className="plan" role="status">
          {known
            ? `saved. koda sells trades you copy from ${known.name} this way now.`
            : 'koda fills this in when you copy them. you can still change it there.'}
        </p>
      )}
      <fieldset className="own-plan">
        <legend>try your own</legend>
        <TargetPicker
          start={FIRST_TRY}
          wholeOnly={mode === 'live'}
          onChange={(next) => {
            setOwn(next)
            if (picked === 'own') setPicked(null)
          }}
        />
      </fieldset>
      <p className="fine">
        {past.length < FEW &&
          `only ${past.length} ${past.length === 1 ? 'trade' : 'trades'}, so this is mostly luck. `}
        tested on {past.length} of {yours ? 'your' : 'their'} newest trades, $
        {REPORT_SIZE_USD} each.{' '}
        {yours
          ? 'a plan can only sell earlier than you did. what would have happened after your sale is not in here.'
          : 'koda still sells when they sell.'}{' '}
        it knows the highest and lowest price
        of each few minutes but not their order, so it counts the low first. a
        plan that fits the past best is often luck, and the next trades will be
        different.
      </p>
    </>
  )
}

interface PlanTestProps {
  /** Who the plan is for. Without it, you can only look. */
  wallet?: string
  /** These are your own trades, not theirs. */
  yours?: boolean
  rounds: TradePath[]
}

/** Tries selling plans on what a trader, or you, really did. */
function PlanTest({ wallet, yours = false, rounds }: PlanTestProps) {
  // The trades of that moment, so a new price does not start it over.
  const [started, setStarted] = useState<TradePath[] | null>(null)
  const title = yours
    ? 'would a stop have helped you?'
    : 'would a stop have helped?'
  // On its own it is a part of the page. For someone, it is a part of theirs.
  const Heading = wallet ? 'h3' : 'h2'
  const [share, setShare] = useState(0)
  const [past, setPast] = useState<PastRound[]>([])

  useEffect(() => {
    if (!started) return
    let gone = false
    loadPast(started, {
      onProgress: (found, next) => {
        if (gone) return
        setPast(found)
        setShare(next)
      },
      isGone: () => gone,
    })
    return () => {
      gone = true
    }
  }, [started])

  if (!started) {
    return (
      <div className="plan-test">
        <Heading>{title}</Heading>
        <p className="fine">
          koda gets the old prices of {yours ? 'your' : 'their'} newest{' '}
          {MOST_ROUNDS} trades and plays them again with other selling plans.
          takes a minute or two, because the free chart service allows only a few questions.
        </p>
        <button
          type="button"
          className="small-button"
          onClick={() => setStarted(rounds)}
        >
          test selling plans
        </button>
      </div>
    )
  }
  return (
    <div className="plan-test">
      <Heading>{title}</Heading>
      {share < 1 && (
        <label className="report-wait">
          getting old prices
          <progress value={share} max={1} />
        </label>
      )}
      {past.length > 0 && (
        <PlanResults wallet={wallet} yours={yours} past={past} />
      )}
      {past.length === 0 && share === 1 && (
        <>
          <p className="fine" role="status">
            no old prices that fit {yours ? 'your' : 'their'} trades. they may
            be too short for a chart, or the free chart service is busy.
          </p>
          <button
            type="button"
            className="small-button"
            onClick={() => {
              setStarted(null)
              setShare(0)
            }}
          >
            try again
          </button>
        </>
      )}
    </div>
  )
}

export default PlanTest
