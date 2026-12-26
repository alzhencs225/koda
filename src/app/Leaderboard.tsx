import { useState } from 'react'
import TraderFace from '../components/TraderFace'
import { dropFromBoard, useBoard } from '../state/board'
import type { Follow, Mode } from '../types/koda'
import {
  formatSignedPercent,
  formatTime,
  shortAddress,
  toneOf,
} from '../utils/format'
import { newFollow } from './newFollow'
import WalletReport from './WalletReport'

const SHOWN = 10

interface LeaderboardProps {
  mode: Mode
  follows: Follow[]
  onCopy: (follow: Follow) => void
}

/** Every wallet you got a report on, best one first. */
function Leaderboard({ mode, follows, onCopy }: LeaderboardProps) {
  const board = useBoard()
  const [all, setAll] = useState(false)
  const [checking, setChecking] = useState<string | null>(null)
  if (board.length === 0) return null

  return (
    <section className="finder">
      <h2>your leaderboard</h2>
      <p className="fine">
        everyone you got a report on, ranked by what copying their typical trade
        would have made, so one lucky win does not count much. the past does not say what comes next.
      </p>
      <ol className="rows">
        {board.slice(0, all ? undefined : SHOWN).map((item) => {
          const { wallet } = item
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
                    {item.won} of {item.finished} trades won. {item.verdict}.
                    checked {formatTime(item.at)}.
                  </p>
                </div>
                <p className="amount">
                  <b className={toneOf(item.perCoinPct)}>
                    {formatSignedPercent(item.perCoinPct)}
                  </b>
                  <span>typical trade</span>
                </p>
                <div className="row-buttons">
                  <button
                    type="button"
                    aria-label={`${checking === wallet ? 'close' : 'check again'}: ${name}`}
                    aria-expanded={checking === wallet}
                    onClick={() =>
                      setChecking(checking === wallet ? null : wallet)
                    }
                  >
                    {checking === wallet ? 'close' : 'check again'}
                  </button>
                  <button
                    type="button"
                    aria-label={`forget ${name}`}
                    onClick={() => dropFromBoard(wallet)}
                  >
                    forget
                  </button>
                  <button
                    type="button"
                    aria-label={`copy ${name} from your leaderboard`}
                    disabled={copied}
                    onClick={() => onCopy(newFollow(mode, wallet, name))}
                  >
                    {copied ? 'copied' : 'copy'}
                  </button>
                </div>
              </div>
              {checking === wallet && <WalletReport address={wallet} />}
            </li>
          )
        })}
      </ol>
      {board.length > SHOWN && (
        <button
          type="button"
          className="small-button"
          onClick={() => setAll(!all)}
        >
          {all ? 'show the top 10' : `show all ${board.length}`}
        </button>
      )}
    </section>
  )
}

export default Leaderboard
