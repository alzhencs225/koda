import { useState } from 'react'
import { resultsByDay, summarize } from '../engine/summary'
import type { Day } from '../engine/summary'
import type { Account } from '../types/koda'
import { formatSignedUsd, formatSpan, formatUsd, toneOf } from '../utils/format'

const PERIODS = [
  { label: '24 hours', days: 1 },
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: 'all', days: null },
]
const MOST_BARS = 30

const dayName = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const nameOf = ({ start }: Day) => dayName.format(start).toLowerCase()
const countOf = (trades: number) =>
  `${trades} ${trades === 1 ? 'trade' : 'trades'}`

/** Gains grow up from the middle line and losses grow down. */
function DayBars({ days }: { days: Day[] }) {
  const [pointed, setPointed] = useState<number | null>(null)
  const largest = Math.max(1, ...days.map((day) => Math.abs(day.resultUsd)))
  const day = pointed === null ? undefined : days[pointed]
  const busy = days.filter((item) => item.trades > 0)
  return (
    <figure className="days" onPointerLeave={() => setPointed(null)}>
      <div
        className="day-bars"
        role="img"
        aria-label={`result for each of the last ${days.length} days. ${busy
          .map((item) => `${nameOf(item)}: ${formatSignedUsd(item.resultUsd)}`)
          .join(', ')}`}
      >
        {days.map((item, index) => (
          <span
            key={item.start}
            data-pointed={pointed === index || undefined}
            onPointerEnter={() => setPointed(index)}
            onPointerDown={() => setPointed(index)}
          >
            {item.trades > 0 && (
              <i
                className={item.resultUsd < 0 ? 'down' : 'up'}
                style={{
                  height: `${Math.max(1, (Math.abs(item.resultUsd) / largest) * 48)}%`,
                }}
              />
            )}
          </span>
        ))}
      </div>
      <figcaption>
        {day ? (
          <>
            <span>{nameOf(day)}</span>
            <b className={toneOf(day.resultUsd)}>
              {formatSignedUsd(day.resultUsd)}
            </b>
            <span>{countOf(day.trades)}</span>
          </>
        ) : (
          <>
            <span>{nameOf(days[0])}</span>
            <span>today</span>
          </>
        )}
      </figcaption>
    </figure>
  )
}

/** How finished trades went, for the stretch of time you pick. */
function Numbers({ account }: { account: Account }) {
  const [days, setDays] = useState<number | null>(7)
  const [openedAt] = useState(() => new Date().toISOString())
  const { positions, history } = account
  // The page can stay open for days, and the history keeps the time meanwhile.
  const latest = history.at(-1)?.at ?? openedAt
  const now = latest > openedAt ? latest : openedAt
  const facts = summarize(positions, now, days)
  const { wonPerLost, averageWin, averageLoss, holdMinutes } = facts
  const money = (value: number | null) =>
    value === null ? 'none yet' : formatSignedUsd(value)

  return (
    <section className="panel numbers" aria-label="your numbers">
      <div className="section-head">
        <h2>your numbers</h2>
        <div className="chips small" role="group" aria-label="how far back">
          {PERIODS.map((period) => (
            <button
              key={period.label}
              type="button"
              aria-pressed={days === period.days}
              onClick={() => setDays(period.days)}
            >
              {period.label}
            </button>
          ))}
        </div>
      </div>
      {facts.trades === 0 ? (
        <p className="empty">no trade finished in this time.</p>
      ) : (
        <>
          <dl className="facts">
            <div>
              <dt>result</dt>
              <dd className={toneOf(facts.resultUsd)}>
                {formatSignedUsd(facts.resultUsd)}
              </dd>
            </div>
            <div>
              <dt>trades won</dt>
              <dd>
                {facts.won} of {facts.trades}
              </dd>
            </div>
            <div>
              <dt>average win</dt>
              <dd>{money(averageWin)}</dd>
            </div>
            <div>
              <dt>average loss</dt>
              <dd>{money(averageLoss)}</dd>
            </div>
            <div>
              <dt>won for each $1 lost</dt>
              <dd>{wonPerLost === null ? 'no losses' : formatUsd(wonPerLost)}</dd>
            </div>
            <div>
              <dt>worst fall</dt>
              <dd>{formatSignedUsd(-facts.worstFall)}</dd>
            </div>
            <div>
              <dt>usually held</dt>
              <dd>
                {holdMinutes === null
                  ? 'unknown'
                  : formatSpan(
                      new Date(0).toISOString(),
                      new Date(holdMinutes * 60_000).toISOString(),
                    )}
              </dd>
            </div>
          </dl>
          {days !== 1 && (
            <DayBars days={resultsByDay(positions, now, days ?? MOST_BARS)} />
          )}
          <p className="fine">
            finished trades only. the worst fall is the most you lost from a high
            point on. {facts.trades < 20 && 'under 20 trades, luck counts for more than skill.'}
          </p>
        </>
      )}
    </section>
  )
}

export default Numbers
