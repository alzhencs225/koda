import type { Targets } from '../types/koda'

/** "+50% / -25% / 20% off the top", or nothing without targets. */
export function describeTargets(targets: Targets): string {
  const { takeProfitPct, stopLossPct, trailPct, sellHalf, maxMinutes } = targets
  return [
    takeProfitPct > 0 && `+${takeProfitPct}%${sellHalf ? ' (half)' : ''}`,
    stopLossPct > 0 && `-${stopLossPct}%`,
    trailPct && `${trailPct}% off the top`,
    maxMinutes && `${maxMinutes} min`,
  ]
    .filter(Boolean)
    .join(' / ')
}
