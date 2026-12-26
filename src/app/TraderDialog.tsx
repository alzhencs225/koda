import Dialog from '../components/Dialog'
import TraderFace from '../components/TraderFace'
import {
  finishedTrades,
  gapOf,
  openPositions,
  saleValue,
} from '../engine/account'
import { ownRounds } from '../engine/replay'
import type { Account, Follow, Mode } from '../types/koda'
import { formatSignedUsd, toneOf } from '../utils/format'
import { describeSize } from './describeSize'
import { finishedOf } from './finished'
import FinishedTrades from './FinishedTrades'
import PlanTest from './PlanTest'
import WalletLook from './WalletLook'

interface TraderDialogProps {
  mode: Mode
  account: Account
  follow: Follow
  onClose: () => void
}

/** How copying one trader has gone for you so far. */
function TraderDialog({ mode, account, follow, onClose }: TraderDialogProps) {
  const theirs = account.positions.filter((item) => item.followId === follow.id)
  const finished = finishedOf(theirs)
  const results = finishedTrades(theirs).map((item) => item.resultUsd)
  const total = results.reduce((sum, result) => sum + result, 0)
  const open = openPositions({ ...account, positions: theirs })
  const openChange = open.reduce(
    (sum, item) => sum + saleValue(account, item) - item.sizeUsd,
    0,
  )

  return (
    <Dialog title={follow.name} onClose={onClose}>
      <div className="ticket">
        <div className="trader-line">
          <TraderFace id={follow.id} />
          <p>{describeSize(follow)}</p>
        </div>
        <dl className="facts">
          <div>
            <dt>finished trades</dt>
            <dd className={toneOf(total)}>{formatSignedUsd(total)}</dd>
          </div>
          <div>
            <dt>open trades</dt>
            <dd className={toneOf(openChange)}>
              {open.length === 0 ? 'none' : formatSignedUsd(openChange)}
            </dd>
          </div>
          <div>
            <dt>trades won</dt>
            <dd>
              {results.length === 0
                ? 'none yet'
                : `${results.filter((result) => result > 0).length} of ${results.length}`}
            </dd>
          </div>
          <div>
            <dt>average result</dt>
            <dd
              className={
                results.length === 0
                  ? undefined
                  : toneOf(total / results.length)
              }
            >
              {results.length === 0
                ? 'none yet'
                : formatSignedUsd(total / results.length)}
            </dd>
          </div>
        </dl>
        {results.length > 0 && results.length < 20 && (
          <p className="fine">
            {results.length} {results.length === 1 ? 'trade is' : 'trades are'}{' '}
            too few to tell luck from skill.
          </p>
        )}
        <section>
          <h3>your copies</h3>
          {mode === 'live' && (
            <p className="fine">
              these are estimates. the autopilot page has the real amounts.
            </p>
          )}
          <FinishedTrades positions={finished} />
          {finished.length > 0 && (
            <PlanTest
              wallet={follow.id}
              yours
              rounds={ownRounds(theirs, gapOf(account))}
            />
          )}
        </section>
        <section>
          <h3>what they did last</h3>
          <WalletLook key={follow.id} address={follow.id} />
        </section>
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            done
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export default TraderDialog
