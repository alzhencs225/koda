import type { Follow } from '../types/koda'
import { formatUsd } from '../utils/format'

/** "$50.00 per trade", "5% of your total value" or "10% of their buy". */
export function describeSize({ sizeMode, sizeUsd, sizePct }: Follow): string {
  if (sizeMode === 'balance') return `${sizePct}% of your total value`
  if (sizeMode === 'match') {
    return `${sizePct}% of their buy, up to ${formatUsd(sizeUsd)}`
  }
  return `${formatUsd(sizeUsd)} per trade`
}
