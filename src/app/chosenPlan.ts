import type { Targets } from '../types/koda'

// The selling plan you picked in a report. koda fills it in when you copy that
// wallet. It is only kept while the page is open.

const plans = new Map<string, Targets>()

export const choosePlan = (wallet: string, targets: Targets) =>
  plans.set(wallet, targets)

export const planFor = (wallet: string): Targets | undefined =>
  plans.get(wallet)
