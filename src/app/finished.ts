import { resultOf } from '../engine/account'
import type { Position } from '../types/koda'

/** Closed trades, newest first. */
export function finishedOf(positions: Position[]): Position[] {
  return positions
    .filter((item) => item.closedAt)
    .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
}

/** Quotes text for a spreadsheet, and stops it from running as a formula. */
function cell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll('"', '""')}"`
}

export function toCsv(positions: Position[]): string {
  const head =
    'coin,trader,bought at,sold at,spent usd,result usd,price paid,price sold,note'
  const lines = positions.map((item) =>
    [
      item.symbol,
      item.traderName,
      item.openedAt,
      item.closedAt ?? '',
      item.sizeUsd,
      resultOf(item) ?? 0,
      item.entryPriceUsd,
      item.exitPriceUsd ?? 0,
      item.note ?? '',
    ]
      .map(cell)
      .join(','),
  )
  return [head, ...lines].join('\r\n')
}
