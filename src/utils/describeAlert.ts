import type { WatchedCoin } from '../types/koda'
import { formatPrice } from './format'

/** "above $2.00 or below $0.50", or nothing without an alert. */
export function describeAlert({ aboveUsd, belowUsd }: WatchedCoin): string {
  return [
    ...(aboveUsd === undefined ? [] : [`above ${formatPrice(aboveUsd)}`]),
    ...(belowUsd === undefined ? [] : [`below ${formatPrice(belowUsd)}`]),
  ].join(' or ')
}
