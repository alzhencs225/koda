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

const smallUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumSignificantDigits: 4,
})

const dateTime = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** 0.005 -> 0.5, without the tail that computers add. */
export const percentOf = (share: number) => Number((share * 100).toFixed(2))

/** 10000 -> "$10,000.00" */
export function formatUsd(value: number): string {
  return usd.format(value)
}

/** 85000 -> "$85k", 0.9 -> "$0.90" */
export function formatCompactUsd(value: number): string {
  // Whole dollars stay short. A single digit after the dot looks unfinished.
  if (Math.abs(value) < 1_000 && !Number.isInteger(value)) return usd.format(value)
  return compactUsd.format(value).toLowerCase()
}

const LOW_DIGITS = '₀₁₂₃₄₅₆₇₈₉'

/**
 * 0.000019423 -> "$0.00001942", 1234.5 -> "$1,234.50". With seven zeros or more
 * it counts them, as other coin sites do: 0.00000000005619 -> "$0.0₁₀5619".
 */
export function formatPrice(value: number): string {
  if (value > 0 && value < 1e-7) {
    const [digits, power] = value.toExponential(3).split('e-')
    const zeros = [...String(Number(power) - 1)].map((digit) => LOW_DIGITS[Number(digit)])
    return `$0.0${zeros.join('')}${digits.replace('.', '').replace(/0+$/, '')}`
  }
  return value >= 1 || value === 0 ? usd.format(value) : smallUsd.format(value)
}

/** How long something lasted: "under a minute", "12 min", "3 h", "2 days", "5 months". */
export function formatSpan(fromIso: string, toIso: string): string {
  const minutes = Math.floor(
    (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60_000,
  )
  if (!(minutes >= 1)) return 'under a minute'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 61) return days === 1 ? '1 day' : `${days} days`
  if (days < 730) return `${Math.floor(days / 30.44)} months`
  return `${Math.floor(days / 365.25)} years`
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
  // A tenth of a percent says nothing on a number this big.
  const size = Math.abs(rounded)
  const shown = size < 1_000 ? size : Math.round(size).toLocaleString('en-US')
  return `${rounded > 0 ? '+' : '-'}${shown}%`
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
