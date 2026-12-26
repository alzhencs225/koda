import { fitBars } from '../engine/replay'
import type { PastRound, TradePath } from '../engine/replay'
import { isSolanaAddress } from '../utils/validation'
import { fetchPast, findPool } from './scan'

// Gets the old prices of someone's trades, so a selling plan can be tried on them.

/** Each trade needs one request, and the free service allows only a few. */
export const MOST_ROUNDS = 8
/** It answers a few requests at once, and after that about five a minute. */
const PAUSE_MS = 1_000
const REST_MS = 12_000
/** Still too busy after this many rests in a row, so it stops with what it has. */
const MOST_RESTS = 3
/** Sold within one bar, a chart cannot show what happened. */
const SHORTEST_MS = 60_000

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The newest trades that lasted long enough for a target to matter. */
export const pickRounds = <T extends TradePath>(rounds: T[], now: number): T[] =>
  rounds
    .filter(
      (round) =>
        isSolanaAddress(round.mint) &&
        endOf(round, now) - Date.parse(round.openedAt) >= SHORTEST_MS,
    )
    .slice(0, MOST_ROUNDS)

/** When your copy would be sold as a whole, or now when it still runs. */
function endOf(round: TradePath, now: number): number {
  const all = round.sales.find((sale) => sale.share >= 0.95)
  if (all) return Date.parse(all.at)
  return round.left < 0.05 ? Date.parse(round.endedAt) : now
}

/** Old prices never change, so a finished trade is asked for only once. */
const known = new Map<string, PastRound | null>()
const MOST_KNOWN = 200

/** Null when there is no chart that fits to it. */
async function loadOne(
  round: TradePath,
  now: number,
): Promise<PastRound | null> {
  const key = `${round.mint} ${round.openedAt} ${round.endedAt}`
  const saved = known.get(key)
  // The prices are the same, but you and they sold at another moment.
  if (saved !== undefined) return saved && { ...saved, round }
  const pool = await findPool(round.mint)
  const end = endOf(round, now)
  const bars =
    pool &&
    fitBars(round, await fetchPast(pool, Date.parse(round.openedAt), end))
  const found = bars ? { round, bars } : null
  if (end !== now) {
    if (known.size >= MOST_KNOWN) known.clear()
    known.set(key, found)
  }
  return found
}

/** Any other answer than "too busy" stays the same when you ask again. */
const isFinal = (error: unknown) =>
  error instanceof Error && /answered 4\d\d/.test(error.message)

interface LoadOptions {
  /** Called after each trade, with everything so far. The share is 0 to 1. */
  onProgress: (found: PastRound[], share: number) => void
  /** Turns true when nobody waits for it any more. */
  isGone: () => boolean
  now?: number
}

export async function loadPast(
  rounds: TradePath[],
  { onProgress, isGone, now = Date.now() }: LoadOptions,
): Promise<void> {
  const picked = pickRounds(rounds, now)
  let found: PastRound[] = []
  let rests = 0
  let pause = PAUSE_MS
  for (let i = 0; i < picked.length && !isGone(); i += 1) {
    if (i > 0) await wait(pause)
    try {
      const one = await loadOne(picked[i], now)
      if (one) found = [...found, one]
    } catch (error) {
      if (!isFinal(error)) {
        if (rests >= MOST_RESTS) break
        rests += 1
        // From now on, only as fast as the service likes it.
        pause = REST_MS
        if (i === 0) await wait(pause)
        i -= 1
        continue
      }
    }
    rests = 0
    onProgress(found, (i + 1) / picked.length)
  }
  onProgress(found, 1)
}
