import { firstFollow } from '../engine/account'
import { getBook } from '../state/realBook'
import type { Follow, Mode } from '../types/koda'

/** Real trades start as small as the limit you chose. */
export function newFollow(mode: Mode, id: string, name: string): Follow {
  const sizeUsd = mode === 'live' ? Math.max(1, getBook().maxTradeUsd) : 50
  return firstFollow(id, name, sizeUsd)
}
