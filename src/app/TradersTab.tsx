import { useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import Switch from '../components/Switch'
import TraderFace from '../components/TraderFace'
import {
  finishedTrades,
  hasLostEnough,
  openPositions,
  removeFollow,
  saveFollow,
} from '../engine/account'
import { updateAccount } from '../state/store'
import type { Account, Follow, Mode } from '../types/koda'
import { formatSignedUsd, toneOf } from '../utils/format'
import CopyDialog from './CopyDialog'
import { startCopying } from './newFollow'
import Leaderboard from './Leaderboard'
import LinkedTrader from './LinkedTrader'
import TraderDialog from './TraderDialog'
import { describeSize } from './describeSize'
import { describeTargets } from './describeTargets'
import TraderFinder from './TraderFinder'
import TraderPicker from './TraderPicker'

interface TradersTabProps {
  mode: Mode
  account: Account
  /** The wallet of a trader that a link asked for. */
  linked?: string
}

function TradersTab({ mode, account, linked }: TradersTabProps) {
  const [editing, setEditing] = useState<Follow | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  // A link to someone you copy already opens your own page about them.
  const viewing = account.follows.find(
    (item) => item.id === (viewingId ?? linked),
  )
  const [removing, setRemoving] = useState<Follow | null>(null)

  function closeViewing() {
    setViewingId(null)
    // Without this, a reload would open the same trader again.
    if (linked) location.hash = '#/app/traders'
  }

  function record(follow: Follow) {
    const results = finishedTrades(
      account.positions.filter((item) => item.followId === follow.id),
    ).map((item) => item.resultUsd)
    return {
      count: results.length,
      result: results.reduce((sum, result) => sum + result, 0),
      isDone: hasLostEnough(account, follow),
    }
  }

  const stillOpen = removing
    ? openPositions(account).filter((item) => item.followId === removing.id)
        .length
    : 0

  return (
    <>
      <div className="page-head">
        <h1>traders</h1>
        <p>everyone you copy gets their own amount and selling plan.</p>
      </div>

      <section>
        <h2>you copy</h2>
        {account.follows.length === 0 ? (
          <p className="empty">nobody yet. pick someone below.</p>
        ) : (
          <ul className="rows">
            {account.follows.map((follow) => {
              const { count, result, isDone } = record(follow)
              return (
                <li key={follow.id} className="follow">
                  <Switch
                    label={`copy ${follow.name}`}
                    checked={follow.active}
                    onChange={(active) =>
                      updateAccount(mode, (current) =>
                        saveFollow(current, { ...follow, active }),
                      )
                    }
                  />
                  <TraderFace id={follow.id} />
                  <div>
                    <button
                      type="button"
                      className="link"
                      onClick={() => setViewingId(follow.id)}
                    >
                      {follow.name}
                    </button>
                    <p>
                      {!follow.active
                        ? 'paused, no new buys. '
                        : isDone &&
                          `no new buys, you lost $${follow.maxLossUsd} or more with them. `}
                      {describeSize(follow)},{' '}
                      {follow.exitMode === 'mirror'
                        ? 'sells when they sell'
                        : 'you decide when to sell'}
                      <span className="targets">{describeTargets(follow)}</span>
                    </p>
                  </div>
                  <p className="amount">
                    {count === 0 ? (
                      <span>no finished trades</span>
                    ) : (
                      <>
                        <b className={toneOf(result)}>
                          {formatSignedUsd(result)}
                        </b>
                        <span>
                          over {count} {count === 1 ? 'trade' : 'trades'}
                        </span>
                      </>
                    )}
                  </p>
                  <div className="row-buttons">
                    <button
                      type="button"
                      aria-label={`edit ${follow.name}`}
                      onClick={() => setEditing(follow)}
                    >
                      edit
                    </button>
                    <button
                      type="button"
                      aria-label={`remove ${follow.name}`}
                      onClick={() => setRemoving(follow)}
                    >
                      remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section>
        <h2>add someone</h2>
        <TraderPicker
          mode={mode}
          follows={account.follows}
        />
      </section>

      <TraderFinder
        mode={mode}
        follows={account.follows}
      />

      <Leaderboard
        mode={mode}
        follows={account.follows}
        onCopy={setEditing}
      />

      {viewing && (
        <TraderDialog
          mode={mode}
          account={account}
          follow={viewing}
          onClose={closeViewing}
        />
      )}
      {linked && !viewing && (
        <LinkedTrader
          key={linked}
          mode={mode}
          wallet={linked}
          onClose={closeViewing}
        />
      )}
      {editing && (
        <CopyDialog
          mode={mode}
          follow={editing}
          isNew={account.follows.every((item) => item.id !== editing.id)}
          onClose={() => setEditing(null)}
          onSave={(follow) =>
            // The leaderboard opens this window for someone new.
            account.follows.some((item) => item.id === follow.id)
              ? updateAccount(mode, (current) => saveFollow(current, follow))
              : startCopying(mode, follow)
          }
        />
      )}
      {removing && (
        <ConfirmDialog
          title={`stop copying ${removing.name}?`}
          confirmLabel="stop copying"
          onClose={() => setRemoving(null)}
          onConfirm={() =>
            updateAccount(mode, (current) => removeFollow(current, removing.id))
          }
        >
          <p>
            {stillOpen === 0
              ? 'you have no open trades with them.'
              : `your ${stillOpen} open ${
                  stillOpen === 1 ? 'trade stays' : 'trades stay'
                } open. they no longer sell when ${removing.name} does, so you decide when.`}
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default TradersTab
