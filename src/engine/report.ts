import { COPY_GAP } from './account'

// Turns a wallet's past trades into a report: how well they did, and what you
// would have if you had copied them. No guesses: only what the chain shows.

export interface PastTrade {
  side: 'buy' | 'sell'
  mint: string
  symbol: string
  tokenAmount: number
  /** Null when no money was involved. */
  paidUsd: number | null
  /** For sales: how much of what they had, from 0 to 1. */
  share?: number
  at: string
}

/** One sale of a round, as your copy would follow it. */
export interface RoundSale {
  at: string
  priceUsd: number
  /** How much of their coins it was, from 0 to 1. */
  share: number
}

/** One coin, from a buy until they are out of it, or until now. */
export interface Round {
  mint: string
  symbol: string
  paidUsd: number
  /** What the sales returned. */
  returnedUsd: number
  /** What the coins they still have are worth. Null without a price. */
  leftUsd: number | null
  /** How much of the coins they still have, from 0 to 1. */
  left: number
  openedAt: string
  /** Their last trade of this coin. */
  endedAt: string
  /** The price of their first buy. */
  entryUsd: number
  sales: RoundSale[]
  /** What copying it would have made, in percent, after the copy gap. */
  copyPct: number
}

export interface Report {
  /** Newest first. */
  rounds: Round[]
  /** The ones they are out of. A coin they went into twice counts twice. */
  finished: number
  won: number
  profitUsd: number
  /** What is lost or won on coins they still hold. */
  openUsd: number
  /** The middle time they hold a coin, in minutes. Null without finished ones. */
  holdMinutes: number | null
  /** The best coin's part of all their gains, from 0 to 1. */
  bestShare: number
  tradesPerDay: number
  /** What you would have made with the same amount every time. */
  copyUsd: number
  warnings: string[]
  /** Only counts warnings. It never says what you should do. */
  verdict: 'no warnings' | 'has warnings' | 'too little to judge'
}

/** Less than this is dust that they will never sell. */
const DUST = 0.05
const FEW_ROUNDS = 8
const FAST_MINUTES = 2
/** Forty an hour. */
const BUSY_PER_DAY = 960
const LUCKY_SHARE = 0.6
const DAY_MS = 24 * 60 * 60 * 1000

function middle(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? sorted[half]
    : (sorted[half - 1] + sorted[half]) / 2
}

const minutesOf = (round: Round) =>
  (Date.parse(round.endedAt) - Date.parse(round.openedAt)) / 60_000

/**
 * Cuts the trades of one coin where they were out of it and bought it again.
 * koda copies that new buy as a new trade, so the report has to count it too.
 */
function splitRounds(trades: PastTrade[]): PastTrade[][] {
  const rounds: PastTrade[][] = []
  let held = 0
  let bought = 0
  let copyLeft = 0
  for (const trade of trades) {
    if (trade.side === 'buy') {
      // Both, because they can have more coins than the ones we saw them buy.
      if (held <= bought * DUST && copyLeft <= DUST) {
        rounds.push([])
        held = 0
        bought = 0
        copyLeft = 1
      }
      held += trade.tokenAmount
      bought += trade.tokenAmount
    } else {
      const known = Math.min(trade.tokenAmount, held)
      copyLeft *= 1 - shareOf(trade, known, held)
      held -= known
    }
    // Sales of coins from before our window have no known cost.
    rounds.at(-1)?.push(trade)
  }
  return rounds
}

/** How much of their coins a sale was, from 0 to 1. */
const shareOf = (sale: PastTrade, known: number, held: number) =>
  Math.min(1, sale.share ?? (held > 0 ? known / held : 1))

/** Follows one round through its trades, oldest first. */
function readRound(seen: PastTrade[], priceUsd: number | null): Round | null {
  // Without the money we cannot tell how it went.
  if (seen.some((trade) => trade.paidUsd === null)) return null

  const [first] = seen
  let held = 0
  let paidUsd = 0
  let returnedUsd = 0
  // Your copy: one buy with their first one, then the same shares as they sell.
  const entry = (first.paidUsd! / first.tokenAmount) * (1 + COPY_GAP)
  let copyLeft = 1
  let copyBack = 0
  const sales: RoundSale[] = []
  for (const trade of seen) {
    const price = trade.paidUsd! / trade.tokenAmount
    if (trade.side === 'buy') {
      held += trade.tokenAmount
      paidUsd += trade.paidUsd!
      continue
    }
    const known = Math.min(trade.tokenAmount, held)
    returnedUsd += known * price
    const share = shareOf(trade, known, held)
    copyBack += copyLeft * share * ((price * (1 - COPY_GAP)) / entry)
    copyLeft *= 1 - share
    held -= known
    sales.push({ at: trade.at, priceUsd: price, share })
  }
  const bought = seen
    .filter((trade) => trade.side === 'buy')
    .reduce((sum, trade) => sum + trade.tokenAmount, 0)
  // No price any more nearly always means that the coin is dead.
  const now = priceUsd ?? 0
  return {
    mint: first.mint,
    symbol: first.symbol,
    paidUsd,
    returnedUsd,
    leftUsd: priceUsd === null ? null : held * priceUsd,
    left: held / bought,
    openedAt: first.at,
    endedAt: seen[seen.length - 1].at,
    entryUsd: first.paidUsd! / first.tokenAmount,
    sales,
    copyPct:
      (copyBack + copyLeft * ((now * (1 - COPY_GAP)) / entry) - 1) * 100,
  }
}

const resultOf = (round: Round) =>
  round.returnedUsd + (round.leftUsd ?? 0) - round.paidUsd

function findWarnings(report: Omit<Report, 'warnings' | 'verdict'>): string[] {
  const { holdMinutes, bestShare, tradesPerDay, profitUsd, openUsd } = report
  const warnings: string[] = []
  if (holdMinutes !== null && holdMinutes < FAST_MINUTES) {
    warnings.push(
      `they usually sell within ${FAST_MINUTES} minutes, so a copy lands too late`,
    )
  }
  if (tradesPerDay > BUSY_PER_DAY) {
    warnings.push('they trade so often that this may be a bot')
  }
  if (report.won > 1 && bestShare > LUCKY_SHARE) {
    warnings.push(
      `one coin made ${Math.round(bestShare * 100)}% of all their gains`,
    )
  }
  if (report.finished > 0 && profitUsd < 0) {
    warnings.push('they lost money on the coins they sold')
  } else if (openUsd < 0 && -openUsd > profitUsd) {
    warnings.push('they lose more on coins they still hold than they won')
  }
  if (report.copyUsd < 0) {
    warnings.push(
      profitUsd > 0
        ? 'they made money, but copies of these trades lost some'
        : 'copies of these trades lost money',
    )
  }
  return warnings
}

/**
 * Trades can be in any order. Prices are what each coin costs now, for the
 * coins they still hold.
 */
export function makeReport(
  trades: PastTrade[],
  prices: Record<string, number>,
  copySizeUsd: number,
): Report {
  const byCoin = new Map<string, PastTrade[]>()
  for (const trade of [...trades].sort((a, b) => a.at.localeCompare(b.at))) {
    byCoin.set(trade.mint, [...(byCoin.get(trade.mint) ?? []), trade])
  }
  const rounds = [...byCoin]
    .flatMap(([mint, list]) =>
      splitRounds(list).flatMap(
        (round) => readRound(round, prices[mint] ?? null) ?? [],
      ),
    )
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt))

  const finished = rounds.filter((round) => round.left < DUST)
  const open = rounds.filter((round) => round.left >= DUST)
  const sum = (list: Round[]) =>
    list.reduce((total, round) => total + resultOf(round), 0)
  const gains = rounds.map(resultOf).filter((result) => result > 0)
  const times = trades.map((trade) => Date.parse(trade.at))
  const days = (Math.max(...times) - Math.min(...times)) / DAY_MS

  const facts = {
    rounds,
    finished: finished.length,
    won: finished.filter((round) => resultOf(round) > 0).length,
    profitUsd: sum(finished),
    openUsd: sum(open),
    holdMinutes: middle(finished.map(minutesOf)),
    bestShare:
      gains.length === 0
        ? 0
        : Math.max(...gains) / gains.reduce((total, gain) => total + gain, 0),
    // A short burst is not a whole day, so count at least an hour.
    tradesPerDay: trades.length === 0 ? 0 : trades.length / Math.max(days, 1 / 24),
    copyUsd: rounds.reduce(
      (total, round) => total + (copySizeUsd * round.copyPct) / 100,
      0,
    ),
  }
  const warnings = findWarnings(facts)
  return {
    ...facts,
    warnings,
    verdict:
      facts.finished < FEW_ROUNDS
        ? 'too little to judge'
        : warnings.length === 0
          ? 'no warnings'
          : 'has warnings',
  }
}
