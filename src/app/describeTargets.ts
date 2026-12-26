import type { Targets } from '../types/koda'

/** "+50% / -25% / 20% off the top", or nothing without targets. */
export function describeTargets(targets: Targets): string {
  const { takeProfitPct, stopLossPct, trailPct, maxMinutes, breakEvenPct } = targets
  const { sellHalf, restProfitPct } = targets
  const half = restProfitPct ? ` (half, rest at +${restProfitPct}%)` : ' (half)'
  return [
    takeProfitPct > 0 && `+${takeProfitPct}%${sellHalf ? half : ''}`,
    stopLossPct > 0 && `-${stopLossPct}%`,
    trailPct && `${trailPct}% off the top`,
    breakEvenPct && `no loss after +${breakEvenPct}%`,
    maxMinutes && `${maxMinutes} min`,
  ]
    .filter(Boolean)
    .join(' / ')
}
