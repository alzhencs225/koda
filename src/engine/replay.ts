import type { Account, Coin, Position, Targets } from '../types/koda'
import {
  applyTargets,
  buyCoin,
  createAccount,
  COPY_GAP,
  firstFollow,
  openPositions,
  startOf,
  totalValue,
  tradeOf,
  traderSold,
} from './account'
import type { Round } from './report'

// Plays an old trade again with other targets, to see what they would have
// done. It uses the same code as autopilot, so the rules are exactly the same.

/** One bar of an old price chart. */
export interface PriceBar {
  /** Seconds since 1970. */
  at: number
  open: number
  high: number
  low: number
  close: number
}

/** The part of a round that a replay needs. */
export type TradePath = Pick<
  Round,
  'mint' | 'symbol' | 'openedAt' | 'endedAt' | 'left' | 'entryUsd' | 'sales'
>

export interface PastRound {
  round: TradePath
  /** Oldest first. They start at the bar in which the trader bought. */
  bars: PriceBar[]
}

/** With a bigger difference, the chart is from another market or coin. */
const MOST_OFF = 1.5
/** koda looks every few seconds, so it sees the prices on the way too. */
const STEP = 0.02
const MOST_STEPS = 200

const within = (price: number, bar: PriceBar) =>
  Math.min(bar.high, Math.max(bar.low, price))

/** From one price to the next in small steps, without the first one. */
export function walk(from: number, to: number): number[] {
  const steps = Math.min(
    MOST_STEPS,
    Math.max(1, Math.ceil(Math.abs(Math.log(to / from)) / STEP)),
  )
  return Array.from({ length: steps }, (_, index) =>
    index === steps - 1 ? to : from * (to / from) ** ((index + 1) / steps),
  )
}

/** The bars that belong to a round, or null when they do not fit to it. */
export function fitBars(round: TradePath, bars: PriceBar[]): PriceBar[] | null {
  const boughtAt = Date.parse(round.openedAt) / 1000
  const good = bars.filter((bar) => bar.low > 0 && bar.high >= bar.low)
  const first = good.findLastIndex((bar) => bar.at <= boughtAt)
  // Without the moment they bought, there is no price to start from.
  if (first === -1) return null
  const off = within(round.entryUsd, good[first]) / round.entryUsd
  if (off > MOST_OFF || off < 1 / MOST_OFF) return null
  return good.slice(first)
}

/** What one old trade would have made with these targets, in percent. */
export function replayRound(
  { round, bars }: PastRound,
  targets: Targets,
): number {
  const { mint, symbol } = round
  const follow = firstFollow('them', symbol, 0)
  const coin = (priceUsd: number): Coin => ({
    symbol,
    priceUsd,
    liquidityUsd: null,
    marketCapUsd: null,
    trail: [],
  })
  const at = (seconds: number) => new Date(seconds * 1000).toISOString()
  const see = (account: Account, priceUsd: number): Account => ({
    ...account,
    coins: { [mint]: coin(priceUsd) },
  })

  const start = createAccount()
  const size = startOf(start) / 10
  let price = within(round.entryUsd, bars[0])
  let account = buyCoin(
    see(start, price),
    'copy',
    mint,
    size,
    targets,
    round.openedAt,
  )
  account = {
    ...account,
    positions: account.positions.map((item) => ({ ...item, followId: 'them' })),
  }

  function goTo(next: number, now: string) {
    for (const step of walk(price, next)) {
      account = applyTargets(see(account, step), now)
    }
    price = next
  }

  for (const [index, bar] of bars.entries()) {
    if (openPositions(account).length === 0) break
    const end = bars[index + 1]?.at ?? Infinity
    const sales = round.sales.filter((sale) => {
      const seconds = Date.parse(sale.at) / 1000
      return seconds < end && (index === 0 || seconds >= bar.at)
    })
    const now = index === 0 ? round.openedAt : at(bar.at)
    if (index > 0) {
      // Between two bars the price can jump, and then a stop lands too late.
      price = bar.open
      account = applyTargets(see(account, price), now)
    }
    if (sales.length > 0) {
      // The order inside a bar is unknown, so only prices we know count.
      for (const sale of sales) {
        goTo(within(sale.priceUsd, bar), sale.at)
        account = traderSold(account, follow, mint, sale.at, undefined, sale.share)
      }
    } else if (index > 0) {
      // The bad price first: when a bar reached both targets, count the loss.
      goTo(bar.low, now)
      goTo(bar.high, now)
    }
    goTo(bar.close, now)
  }
  return ((totalValue(account) - startOf(account)) / size) * 100
}

export interface PlanResult {
  /** Percent, in the order of the trades. */
  each: number[]
  won: number
  /** All of them together with the same amount every time. */
  totalUsd: number
}

export function testPlan(
  rounds: PastRound[],
  targets: Targets,
  sizeUsd: number,
): PlanResult {
  const each = rounds.map((round) => replayRound(round, targets))
  return {
    each,
    won: each.filter((percent) => percent > 0).length,
    totalUsd: each.reduce((sum, percent) => sum + (sizeUsd * percent) / 100, 0),
  }
}

const NONE: Targets = { takeProfitPct: 0, stopLossPct: 0 }

/** Common selling plans. The first one has no targets, to compare with. */
export const PLANS: { label: string; targets: Targets }[] = [
  { label: 'only sell when they do', targets: NONE },
  { label: 'stop at -25%', targets: { ...NONE, stopLossPct: 25 } },
  { label: 'stop at -50%', targets: { ...NONE, stopLossPct: 50 } },
  { label: '+50% or -25%', targets: { takeProfitPct: 50, stopLossPct: 25 } },
  { label: '+100% or -50%', targets: { takeProfitPct: 100, stopLossPct: 50 } },
  { label: '30% below the top', targets: { ...NONE, trailPct: 30 } },
]

/** Your own finished trades, newest first, ready to be played again. */
export function ownRounds(positions: Position[], gap = COPY_GAP): TradePath[] {
  const trades = new Map<string, Position[]>()
  for (const item of positions) {
    trades.set(tradeOf(item), [...(trades.get(tradeOf(item)) ?? []), item])
  }
  return [...trades.values()]
    .flatMap((parts) => {
      // What is still open has no end to compare with.
      if (parts.some((part) => !part.closedAt)) return []
      const sold = [...parts].sort((a, b) =>
        a.closedAt!.localeCompare(b.closedAt!),
      )
      let left = sold.reduce((sum, part) => sum + part.sizeUsd, 0)
      const sales = sold.map((part, index) => {
        const share = index === sold.length - 1 ? 1 : part.sizeUsd / left
        left -= part.sizeUsd
        return {
          at: part.closedAt!,
          priceUsd: (part.exitPriceUsd ?? 0) / (1 - gap),
          share,
        }
      })
      const [{ coinId, symbol, openedAt, entryPriceUsd }] = sold
      return [
        {
          mint: coinId,
          symbol,
          openedAt,
          endedAt: sales[sales.length - 1].at,
          left: 0,
          entryUsd: entryPriceUsd / (1 + gap),
          sales,
        },
      ]
    })
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
}
