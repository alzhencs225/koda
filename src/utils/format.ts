const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const dateTime = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** 10000 -> "$10,000.00" */
export function formatUsd(value: number): string {
  return usd.format(value)
}

/** 85000 -> "$85k" */
export function formatCompactUsd(value: number): string {
  return compactUsd.format(value).toLowerCase()
}

/** 33.3 -> "+$33.30", -20 -> "-$20.00", 0 -> "$0.00" */
export function formatSignedUsd(value: number): string {
  const cents = Math.round(value * 100) / 100
  if (cents === 0) return usd.format(0)
  return `${cents > 0 ? '+' : '-'}${usd.format(Math.abs(cents))}`
}

/** 12.345 -> "+12.3%", -5 -> "-5%", 0 -> "0%" */
export function formatSignedPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10
  if (rounded === 0) return '0%'
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded)}%`
}

/** The class that colors a gain or a loss. Nothing for an even result. */
export function toneOf(value: number): 'gain' | 'loss' | undefined {
  const cents = Math.round(value * 100)
  if (cents === 0) return undefined
  return cents > 0 ? 'gain' : 'loss'
}

/** Keeps the first and last four characters. Never changes letter case. */
export function shortAddress(address: string): string {
  if (address.length <= 10) return address
  return `${address.slice(0, 4)}…${address.slice(-4)}`
}

export function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'unknown time'
  return dateTime.format(date).toLowerCase()
}
