import { useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import Switch from '../components/Switch'
import TraderFace from '../components/TraderFace'
import {
  openPositions,
  removeFollow,
  resultOf,
  saveFollow,
} from '../engine/account'
import { updateAccount } from '../state/store'
import type { Account, Follow, Mode } from '../types/koda'
import { formatSignedUsd, toneOf } from '../utils/format'
import CopyDialog from './CopyDialog'
import Leaderboard from './Leaderboard'
import TraderDialog from './TraderDialog'
import { describeSize } from './describeSize'
import { describeTargets } from './describeTargets'
import TraderFinder from './TraderFinder'
import TraderPicker from './TraderPicker'

interface TradersTabProps {
  mode: Mode
  account: Account
}

function TradersTab({ mode, account }: TradersTabProps) {
  const [editing, setEditing] = useState<Follow | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const viewing = account.follows.find((item) => item.id === viewingId)
  const [removing, setRemoving] = useState<Follow | null>(null)

  function record(follow: Follow) {
    const results = account.positions
      .filter((item) => item.followId === follow.id)
      .flatMap((item) => resultOf(item) ?? [])
    return {
      count: results.length,
      result: results.reduce((sum, result) => sum + result, 0),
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
              const { count, result } = record(follow)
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
                      {!follow.active && 'paused, no new buys. '}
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
          startsAutopilot={account.follows.length === 0}
        />
      </section>

      <TraderFinder
        mode={mode}
        follows={account.follows}
        startsAutopilot={account.follows.length === 0}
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
          onClose={() => setViewingId(null)}
        />
      )}
      {editing && (
        <CopyDialog
          mode={mode}
          follow={editing}
          isNew={account.follows.every((item) => item.id !== editing.id)}
          onClose={() => setEditing(null)}
          onSave={(follow) => updateAccount(mode, (current) => saveFollow(current, follow))}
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
