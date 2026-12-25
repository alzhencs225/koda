import { useEffect, useState } from 'react'
import TraderFace from '../components/TraderFace'
import { saveFollow } from '../engine/account'
import { findTraders } from '../live/findTraders'
import type { Candidate } from '../live/findTraders'
import { REPORT_SIZE_USD, studyWallet } from '../live/peekWallet'
import type { WalletReport } from '../live/peekWallet'
import { addToBoard } from '../state/board'
import { getState, updateAccount } from '../state/store'
import type { Follow, Mode } from '../types/koda'
import { formatSignedUsd, shortAddress, toneOf } from '../utils/format'
import CopyDialog from './CopyDialog'
import { newFollow } from './newFollow'
import { ReportView } from './WalletReport'

const STUDIED = 8
const LOOK_BACK = 250

interface Found extends Candidate {
  /** Undefined while koda reads it, null when that did not work. */
  report?: WalletReport | null
}

/** Kept while the page is open, so another tab does not start it over. */
let last: Found[] | null = null

/** Judged winners first, then the ones with too few trades, then the rest. */
function rank(list: Found[]): Found[] {
  const group = ({ report }: Found) => {
    if (!report || report.finished === 0) return 0
    if (report.copyUsd <= 0) return 1
    return report.verdict === 'too little to judge' ? 2 : 3
  }
  return [...list].sort(
    (a, b) =>
      group(b) - group(a) || (b.report?.copyUsd ?? 0) - (a.report?.copyUsd ?? 0),
  )
}

interface TraderFinderProps {
  mode: Mode
  follows: Follow[]
  startsAutopilot?: boolean
}

/** Looks for wallets that do well today, and checks each one's past. */
function TraderFinder({
  mode,
  follows,
  startsAutopilot = false,
}: TraderFinderProps) {
  const [found, setFound] = useState<Found[] | null>(last)
  const [run, setRun] = useState(0)
  const [failed, setFailed] = useState(false)
  const [reading, setReading] = useState<string | null>(null)
  const [draft, setDraft] = useState<Follow | null>(null)
  const checked = found?.filter((item) => item.report !== undefined).length ?? 0
  const busy = run > 0 && !failed && (!found || checked < found.length)

  useEffect(() => {
    if (run === 0) return
    let gone = false
    const show = (list: Found[]) => {
      if (gone) return
      last = list
      setFound(list)
    }
    async function look() {
      let list: Found[] = (await findTraders()).slice(0, STUDIED)
      show(list)
      // One at a time, to be gentle on the free connection.
      for (const { wallet } of list) {
        if (gone) return
        const report = await studyWallet(getState().rpcUrl, wallet, {
          lookBack: LOOK_BACK,
        }).catch(() => null)
        if (report && !gone) addToBoard(wallet, report)
        list = list.map((item) =>
          item.wallet === wallet ? { ...item, report } : item,
        )
        show(list)
      }
      show(rank(list))
    }
    look().catch(() => !gone && setFailed(true))
    return () => {
      gone = true
      // A half finished list would never be finished, so forget it.
      if (last?.some((item) => item.report === undefined)) last = null
    }
  }, [run])

  return (
    <section className="finder">
      <div className="section-head">
        <h2>find traders</h2>
        <button
          type="button"
          className={found ? 'small-button' : 'primary'}
          disabled={busy}
          onClick={() => {
            setFailed(false)
            setFound(null)
            setRun(run + 1)
          }}
        >
          {busy
            ? found
              ? `checking ${checked + 1} of ${found.length}`
              : 'looking'
            : found
              ? 'look again'
              : 'look for traders'}
        </button>
      </div>
      <p className="fine">
        koda looks at wallets that took money out of today's biggest risers. then
        it reads each one's past, and works out what copying them with $
        {REPORT_SIZE_USD} per coin would have made you.
        they were picked because today went well, so expect less from other days.
      </p>
      {failed && (
        <p className="error" role="alert">
          the free market service is busy. try again in a minute.
        </p>
      )}
      {found?.length === 0 && (
        <p className="empty">nobody stood out right now. try again later.</p>
      )}
      {found && found.length > 0 && (
        <ol className="rows">
          {found.map(({ wallet, coins, report }) => {
            const name = shortAddress(wallet)
            const copied = follows.some((follow) => follow.id === wallet)
            return (
              <li key={wallet}>
                <div className="found">
                  <TraderFace id={wallet} />
                  <div>
                    <a
                      className="mono"
                      href={`https://solscan.io/account/${wallet}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {name}
                    </a>
                    <p>
                      {report === undefined
                        ? `won on ${coins.slice(0, 3).join(', ')} today. reading their past.`
                        : report === null
                          ? 'could not read their past.'
                          : report.finished === 0
                            ? 'no finished trades to judge.'
                            : `${report.won} of ${report.finished} coins won. ${report.verdict}.`}
                    </p>
                  </div>
                  <p className="amount">
                    {report && (
                      <>
                        <b className={toneOf(report.copyUsd)}>
                          {formatSignedUsd(report.copyUsd)}
                        </b>
                        <span>if you had copied</span>
                      </>
                    )}
                  </p>
                  <div className="row-buttons">
                    <button
                      type="button"
                      aria-label={`report of ${name}`}
                      aria-expanded={reading === wallet}
                      disabled={!report}
                      onClick={() =>
                        setReading(reading === wallet ? null : wallet)
                      }
                    >
                      report
                    </button>
                    <button
                      type="button"
                      aria-label={`copy ${name}`}
                      disabled={copied}
                      onClick={() => setDraft(newFollow(mode, wallet, name))}
                    >
                      {copied ? 'copied' : 'copy'}
                    </button>
                  </div>
                </div>
                {reading === wallet && report && <ReportView report={report} />}
              </li>
            )
          })}
        </ol>
      )}
      {draft && (
        <CopyDialog
          mode={mode}
          follow={draft}
          isNew
          onClose={() => setDraft(null)}
          onSave={(follow) =>
            updateAccount(mode, (account) => ({
              ...saveFollow(account, follow),
              autopilot:
                mode === 'practice' && (startsAutopilot || account.autopilot),
            }))
          }
        />
      )}
    </section>
  )
}

export default TraderFinder
