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
}

/** Runs the account that is on screen for as long as autopilot is on. */
export function useAutopilot(mode: Mode, running: boolean): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>({
    checkedAt: null,
    problem: null,
  })

  useEffect(() => {
    if (!running || mode !== 'practice') return
    const timer = setInterval(() => {
      if (document.hidden) return
      updateAccount('practice', (account) =>
        practiceStep(account, new Date().toISOString()),
      )
    }, PRACTICE_STEP_MS)
    return () => clearInterval(timer)
  }, [mode, running])

  useEffect(() => {
    if (!running || mode !== 'live') return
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
        setStatus({ checkedAt: now, problem: null })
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
  }, [mode, running])

  return status
}
