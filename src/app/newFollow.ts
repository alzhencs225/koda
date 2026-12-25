import { getBook } from '../state/realBook'
import type { Follow, Mode } from '../types/koda'

/** The settings a new trader starts with. */
export function newFollow(mode: Mode, id: string, name: string): Follow {
  return {
    id,
    name,
    active: true,
    sizeMode: 'fixed',
    // Real trades start as small as the limit you chose.
    sizeUsd: mode === 'live' ? Math.max(1, getBook().maxTradeUsd) : 50,
    sizePct: 5,
    exitMode: 'mirror',
    takeProfitPct: 0,
    stopLossPct: 50,
  }
}
