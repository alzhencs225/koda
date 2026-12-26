import { useEffect, useState } from 'react'
import { walletsOf } from '../engine/account'
import { listenTo } from '../live/listen'
import { applyNews, gatherNews, gatherPrices } from '../live/liveRound'
import { syncWallet } from '../live/liveWallet'
import { getBook } from '../state/realBook'
import { getState, updateAccount, useKoda } from '../state/store'
import type { Mode } from '../types/koda'

const ROUND_MS = 10_000
/** Prices alone are cheap to ask for, so targets are checked more often. */
const PRICES_MS = 4_000
/** While Solana tells us about new trades, asking for them can wait. */
const CALM_ROUND_MS = 15_000
/** A very busy wallet cannot make koda ask faster than this. */
const MIN_GAP_MS = 2_000
/** Wait longer after a failure, so a struggling service can recover. */
const RETRY_MS = 30_000

export interface LiveStatus {
  checkedAt: string | null
  problem: string | null
  /** Another tab is already running autopilot, so this one waits. */
  elsewhere: boolean
  /** New trades arrive the moment they happen. */
  instant: boolean
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'unknown error'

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
function useTurn(name: string, wanted: boolean): boolean {
  const [mine, setMine] = useState(false)
  useEffect(() => {
    if (!wanted || !CAN_TAKE_TURNS) return
    const waiting = new AbortController()
    let finish = () => {}
    navigator.locks
      .request(name, { signal: waiting.signal }, () => {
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
  }, [name, wanted])
  return wanted && (mine || !CAN_TAKE_TURNS)
}

/** Runs one account for as long as autopilot is on. */
export function useAutopilot(mode: Mode, running: boolean): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>({
    checkedAt: null,
    problem: null,
    elsewhere: false,
    instant: false,
  })
  const { state } = useKoda()
  // The effect below starts over when someone is added or removed.
  const wallets = walletsOf(state[mode]).join()
  const { rpcUrl } = state
  const visible = useVisible()
  const myTurn = useTurn(`koda-autopilot-${mode}`, running)

  useEffect(() => {
    if (!myTurn) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    let busy = false
    let nudged = false
    let fullAt = 0
    /** After a problem, wallets rest for a while. Prices go on. */
    let pausedUntil = 0

    const listener = listenTo(rpcUrl, wallets ? wallets.split(',') : [], () => {
      nudged = true
      // After a problem, a busy wallet must not make koda ask even more.
      if (busy || Date.now() < pausedUntil) return
      clearTimeout(timer)
      timer = setTimeout(round, Math.max(0, fullAt + MIN_GAP_MS - Date.now()))
    })

    async function round() {
      let wait = PRICES_MS
      busy = true
      const instant = listener.ready()
      const every = instant ? CALM_ROUND_MS : ROUND_MS
      const full =
        Date.now() >= pausedUntil && (nudged || Date.now() - fullAt >= every)
      try {
        // Real buys need to know what is really in the wallet. Without that,
        // koda still looks at prices, so your targets keep working.
        let problem: string | undefined
        if (mode === 'live') {
          await syncWallet().catch((error: unknown) => {
            problem = messageOf(error)
          })
        }
        const state = getState()
        const reads = full && !problem
        if (full) {
          nudged = false
          fullAt = Date.now()
        }
        const news = reads
          ? await gatherNews(state[mode], state.rpcUrl)
          : await gatherPrices(state[mode])
        if (stopped) return
        // The doorbell can ring before the transaction can be read.
        if (news.unread) nudged = true
        if (full && (problem || news.tired)) pausedUntil = Date.now() + RETRY_MS
        problem ??= news.problem
        const now = new Date().toISOString()
        const real =
          mode === 'live' ? { mostUsd: getBook().maxTradeUsd } : undefined
        updateAccount(mode, (account) => applyNews(account, news, now, real))
        setStatus((current) => ({
          checkedAt: problem ? current.checkedAt : now,
          // A round with only prices says nothing about the wallets.
          problem: problem?.toLowerCase() ?? (full ? null : current.problem),
          elsewhere: false,
          instant,
        }))
      } catch (error) {
        if (stopped) return
        wait = RETRY_MS
        pausedUntil = Date.now() + RETRY_MS
        fullAt = 0
        const problem = messageOf(error).toLowerCase()
        setStatus((current) => ({ ...current, problem }))
      }
      busy = false
      if (nudged && Date.now() >= pausedUntil) wait = Math.min(wait, MIN_GAP_MS)
      timer = setTimeout(round, wait)
    }

    void round()
    return () => {
      stopped = true
      clearTimeout(timer)
      listener.stop()
    }
  }, [mode, myTurn, wallets, rpcUrl])

  return { ...status, elsewhere: running && visible && !myTurn }
}
