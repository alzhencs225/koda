import type { Follow } from '../types/koda'

/** The settings a new trader starts with. */
export function newFollow(id: string, name: string): Follow {
  return {
    id,
    name,
    active: true,
    sizeMode: 'fixed',
    sizeUsd: 50,
    sizePct: 5,
    exitMode: 'mirror',
    takeProfitPct: 0,
    stopLossPct: 50,
  }
}
