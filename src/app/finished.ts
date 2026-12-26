import { resultOf } from '../engine/account'
import type { RealTrade } from '../engine/realPlan'
import { LAMPORTS } from '../live/realTrade'
import type { Position } from '../types/koda'

/** Closed trades, newest first. */
export function finishedOf(positions: Position[]): Position[] {
  return positions
    .filter((item) => item.closedAt)
    .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
}

export type Outcome = 'all' | 'won' | 'lost'

/** The trades that fit what you typed: a coin, a trader or your note. */
export function findFinished(
  positions: Position[],
  outcome: Outcome,
  text: string,
): Position[] {
  const wanted = text.trim().toLowerCase()
  return positions.filter((item) => {
    const result = resultOf(item) ?? 0
    if (outcome === 'won' && result <= 0) return false
    if (outcome === 'lost' && result >= 0) return false
    return [item.symbol, item.traderName, item.note ?? ''].some((part) =>
      part.toLowerCase().includes(wanted),
    )
  })
}

/** Quotes text for a spreadsheet, and stops it from running as a formula. */
function cell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll('"', '""')}"`
}

const toLines = (head: string, rows: (string | number)[][]) =>
  [head, ...rows.map((row) => row.map(cell).join(','))].join('\r\n')

/** Every real order, for your own books. Amounts come from Solana itself. */
export const realToCsv = (trades: RealTrade[]): string =>
  toLines(
    'time,side,coin,coin address,status,sol change with fees,planned usd,transaction,wallet,note',
    trades.map((trade) => [
      trade.at,
      trade.side,
      trade.symbol,
      trade.mint,
      trade.status,
      trade.lamports === undefined ? '' : trade.lamports / LAMPORTS,
      trade.usd,
      trade.signature ?? '',
      trade.wallet,
      trade.note ?? '',
    ]),
  )

export function toCsv(positions: Position[]): string {
  const head =
    'coin,trader,bought at,sold at,spent usd,result usd,price paid,price sold,note'
  return toLines(
    head,
    positions.map((item) => [
      item.symbol,
      item.traderName,
      item.openedAt,
      item.closedAt ?? '',
      item.sizeUsd,
      resultOf(item) ?? 0,
      item.entryPriceUsd,
      item.exitPriceUsd ?? 0,
      item.note ?? '',
    ]),
  )
}
