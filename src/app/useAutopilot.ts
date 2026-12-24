import { useEffect, useState } from 'react'
import { practiceStep } from '../engine/practice'
import { applyNews, gatherNews } from '../live/liveRound'
import { getState, updateAccount } from '../state/store'
import type { Mode } from '../types/koda'

const PRACTICE_STEP_MS = 2_500
const LIVE_ROUND_MS = 10_000
/** Wait longer after a failure, so a struggling service can recover. */
const LIVE_RETRY_MS = 30_000

export interface LiveStatus {
  checkedAt: string | null
  problem: string | null
  /** Another tab is already running autopilot, so this one waits. */
  elsewhere: boolean
}

/** Missing in very old browsers and on pages without https. */
const CAN_TAKE_TURNS = 'locks' in navigator

function useVisible(): boolean {
  const [visible, setVisible] = useState(!document.hidden)
  useEffect(() => {
    const read = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])
  return visible
}

/**
 * True when this tab may run autopilot. Two tabs would copy every trade twice,
 * so the browser gives the turn to one tab and passes it on when that closes.
 */
function useTurn(wanted: boolean): boolean {
  const [mine, setMine] = useState(false)
  useEffect(() => {
    if (!wanted || !CAN_TAKE_TURNS) return
    const waiting = new AbortController()
    let finish = () => {}
    navigator.locks
      .request('koda-autopilot', { signal: waiting.signal }, () => {
        if (waiting.signal.aborted) return
        setMine(true)
        return new Promise<void>((resolve) => {
          finish = resolve
        })
      })
      // Stopping before it was our turn also ends up here.
      .catch(() => {})
    return () => {
      waiting.abort()
      finish()
      setMine(false)
    }
  }, [wanted])
  return wanted && (mine || !CAN_TAKE_TURNS)
}

/** Runs the account that is on screen for as long as autopilot is on. */
export function useAutopilot(
  mode: Mode,
  running: boolean,
  speed: number,
): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>({
    checkedAt: null,
    problem: null,
    elsewhere: false,
  })
  const visible = useVisible()
  // The practice market stands still in the background. Live keeps going.
  const myTurn = useTurn(running && (mode === 'live' || visible))

  useEffect(() => {
    if (!myTurn || mode !== 'practice') return
    const timer = setInterval(() => {
      updateAccount('practice', (account) =>
        practiceStep(account, new Date().toISOString()),
      )
    }, PRACTICE_STEP_MS / speed)
    return () => clearInterval(timer)
  }, [mode, myTurn, speed])

  useEffect(() => {
    if (!myTurn || mode !== 'live') return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>

    async function round() {
      let wait = LIVE_ROUND_MS
      try {
        const { live, rpcUrl } = getState()
        const news = await gatherNews(live, rpcUrl)
        if (stopped) return
        const now = new Date().toISOString()
        updateAccount('live', (account) => applyNews(account, news, now))
        setStatus({ checkedAt: now, problem: null, elsewhere: false })
      } catch (error) {
        if (stopped) return
        wait = LIVE_RETRY_MS
        const detail = error instanceof Error ? error.message : 'unknown error'
        setStatus((current) => ({
          ...current,
          problem: detail.toLowerCase(),
        }))
      }
      timer = setTimeout(round, wait)
    }

    void round()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [mode, myTurn])

  return { ...status, elsewhere: running && visible && !myTurn }
}
