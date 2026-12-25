import { useSyncExternalStore } from 'react'
import type { Report } from '../engine/report'
import { cleanDate } from '../utils/clean'
import { isSolanaAddress } from '../utils/validation'
import { onVaultChange, vault } from './vault'

// Your own leaderboard: the result of every report you made. It stays in this
// browser, locked like everything else.

const BOARD_KEY = 'koda_board_v1'
const MAX_ENTRIES = 60

export interface BoardEntry {
  wallet: string
  at: string
  /** Coins in the report, and how many of the sold ones they won. */
  coins: number
  finished: number
  won: number
  /** What copying their middle coin would have made, in percent. */
  perCoinPct: number
  verdict: Report['verdict']
}

/** What koda says now, and what older versions called the same results. */
const VERDICTS = [
  'no warnings',
  'has warnings',
  'too little to judge',
  'worth a look',
  'be careful',
]

const isEntry = (value: unknown): value is BoardEntry => {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.wallet === 'string' &&
    isSolanaAddress(item.wallet) &&
    cleanDate(item.at) !== null &&
    VERDICTS.includes(item.verdict as string) &&
    ['coins', 'finished', 'won', 'perCoinPct'].every((key) =>
      Number.isFinite(item[key]),
    )
  )
}

const OLD_NAMES: Record<string, Report['verdict']> = {
  'worth a look': 'no warnings',
  'be careful': 'has warnings',
}
const renamed = (entry: BoardEntry): BoardEntry => ({
  ...entry,
  verdict: OLD_NAMES[entry.verdict] ?? entry.verdict,
})

export function readBoard(text: string | null): BoardEntry[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]')
    return Array.isArray(list) ? list.filter(isEntry).map(renamed) : []
  } catch {
    return []
  }
}

/** Enough finished trades first, then the best result per coin. */
export function rankBoard(list: BoardEntry[]): BoardEntry[] {
  const known = (item: BoardEntry) =>
    item.verdict === 'too little to judge' ? 0 : 1
  return [...list].sort(
    (a, b) => known(b) - known(a) || b.perCoinPct - a.perCoinPct,
  )
}

/** Puts in a new result. A full board drops its lowest place. */
export function withEntry(
  list: BoardEntry[],
  wallet: string,
  report: Report,
  at: string,
): BoardEntry[] {
  const others = list.filter((item) => item.wallet !== wallet)
  const { rounds, finished, won, verdict } = report
  if (rounds.length === 0) return others
  // The middle one, so a single lucky coin cannot win the first place.
  const sorted = rounds.map((round) => round.copyPct).sort((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  const perCoinPct =
    sorted.length % 2 === 1
      ? sorted[half]
      : (sorted[half - 1] + sorted[half]) / 2
  const entry = {
    wallet,
    at,
    coins: rounds.length,
    finished,
    won,
    perCoinPct,
    verdict,
  }
  return rankBoard([...others, entry]).slice(0, MAX_ENTRIES)
}

function load(): BoardEntry[] {
  try {
    return readBoard(vault.getItem(BOARD_KEY))
  } catch {
    return []
  }
}

let board: BoardEntry[] | null = null
const listeners = new Set<() => void>()
const getBoard = () => (board ??= load())

function publish(next: BoardEntry[]) {
  board = next
  for (const listener of listeners) listener()
}

function save(next: BoardEntry[]) {
  try {
    vault.setItem(BOARD_KEY, JSON.stringify(next))
  } catch {
    // Not saved, but still good to look at until the page closes.
  }
  publish(next)
}

// Another koda tab changed it.
onVaultChange((name) => {
  if (name === BOARD_KEY) publish(load())
})

export const addToBoard = (wallet: string, report: Report) =>
  save(withEntry(getBoard(), wallet, report, new Date().toISOString()))

export const dropFromBoard = (wallet: string) =>
  save(getBoard().filter((item) => item.wallet !== wallet))

export function useBoard(): BoardEntry[] {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getBoard)
}
