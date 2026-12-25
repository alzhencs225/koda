import { useEffect, useState } from 'react'
import { REPORT_SIZE_USD, studyWallet } from '../live/peekWallet'
import type { WalletReport as Study } from '../live/peekWallet'
import { addToBoard } from '../state/board'
import { getState } from '../state/store'
import {
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
  toneOf,
} from '../utils/format'

/** Far enough to judge most people, and still quick to read. */
const LOOK_BACK = 250
const SHOWN = 8

function heldFor(minutes: number | null): string {
  if (minutes === null) return 'unknown'
  if (minutes < 1) return 'under a minute'
  if (minutes < 120) return `${Math.round(minutes)} min`
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} hours`
  return `${Math.round(minutes / 60 / 24)} days`
}

/** How well a wallet did, and what copying it would have made. */
export function ReportView({ report }: { report: Study }) {
  const { rounds, finished, won, checked } = report
  if (rounds.length === 0) {
    return (
      <p className="fine" role="status">
        their last {checked} transactions have no trades that koda can follow
        from start to end.
      </p>
    )
  }
  const size = formatUsd(REPORT_SIZE_USD).replace('.00', '')
  return (
    <div className="report" role="status">
      <p className="report-verdict" data-verdict={report.verdict}>
        {report.verdict}
      </p>
      <dl className="facts">
        <div>
          <dt>coins won</dt>
          <dd>{finished === 0 ? 'none sold yet' : `${won} of ${finished}`}</dd>
        </div>
        <div>
          <dt>they made</dt>
          <dd className={toneOf(report.profitUsd)}>
            {formatSignedUsd(report.profitUsd)}
          </dd>
        </div>
        <div>
          <dt>on coins they still hold</dt>
          <dd className={toneOf(report.openUsd)}>
            {formatSignedUsd(report.openUsd)}
          </dd>
        </div>
        <div>
          <dt>usually hold for</dt>
          <dd>{heldFor(report.holdMinutes)}</dd>
        </div>
      </dl>
      <p className="plan">
        copying all {rounds.length} coins with {size} each would have made you{' '}
        <strong className={toneOf(report.copyUsd)}>
          {formatSignedUsd(report.copyUsd)}
        </strong>
        .
      </p>
      {report.warnings.length > 0 && (
        <div className="heads-up">
          <strong>before you copy them</strong>
          {report.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      )}
      <ul className="rows look-list" tabIndex={0} aria-label="coin by coin">
        {rounds.slice(0, SHOWN).map((round) => (
          <li key={round.mint}>
            <strong>{round.symbol}</strong>
            <span>
              {round.left < 0.05
                ? 'sold'
                : round.leftUsd === null
                  ? 'still held, no price any more'
                  : 'still held'}
            </span>
            <b className={toneOf(round.copyPct)}>
              {formatSignedPercent(round.copyPct)}
            </b>
          </li>
        ))}
      </ul>
      <p className="fine">
        from their last {checked} transactions. the copy numbers count a 1%
        worse price each way, but not your rules or targets. the past does not
        say what comes next.
      </p>
    </div>
  )
}

/** Reads the wallet and shows its report. Give it a key per address. */
function WalletReport({ address }: { address: string }) {
  const [report, setReport] = useState<Study | null>(null)
  const [failed, setFailed] = useState(false)
  const [share, setShare] = useState(0)

  useEffect(() => {
    let gone = false
    studyWallet(getState().rpcUrl, address, {
      lookBack: LOOK_BACK,
      onProgress: (next) => !gone && setShare(next),
    })
      .then((found) => {
        if (gone) return
        setReport(found)
        addToBoard(address, found)
      })
      .catch(() => !gone && setFailed(true))
    return () => {
      gone = true
    }
  }, [address])

  if (failed) {
    return (
      <p className="error" role="alert">
        could not finish the report. the free connection may be busy, so try
        again in a moment.
      </p>
    )
  }
  if (!report) {
    return (
      <label className="report-wait">
        reading their history
        <progress value={share} max={1} />
      </label>
    )
  }
  return <ReportView report={report} />
}

export default WalletReport
