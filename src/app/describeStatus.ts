import { openPositions } from '../engine/account'
import { ordersOf } from '../engine/orders'
import type { Account } from '../types/koda'
import { formatTime } from '../utils/format'
import type { LiveStatus } from './useAutopilot'

/** What autopilot is doing right now, in one line. */
export function describeStatus(account: Account, status: LiveStatus): string {
  const names = account.follows
    .filter((follow) => follow.active)
    .map((follow) => follow.name)
  const waiting = openPositions(account).length + ordersOf(account).length
  if (names.length === 0 && waiting === 0) {
    return 'you are not copying anyone right now.'
  }
  if (!account.autopilot) return 'paused. nothing is bought or sold for you.'

  const copying =
    names.length === 0
      ? 'watching your trades and orders while this page is open.'
      : `copying ${listNames(names)} while this page is open.`
  if (status.elsewhere) {
    return 'autopilot is running in another koda tab. it moves here when you close that one.'
  }
  if (status.problem) {
    return `${copying} the last check failed (${status.problem}), trying again soon.`
  }
  if (!status.checkedAt) return `${copying} making the first check.`
  if (status.instant) {
    return `${copying} new trades arrive within seconds.`
  }
  return `${copying} last checked ${formatTime(status.checkedAt)}.`
}

function listNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`
}
