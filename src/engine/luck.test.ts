import { expect, it } from 'vitest'
import { applyNews } from '../live/liveRound'
import type { LiveNews, SeenTrade } from '../live/liveRound'
import { readBackup } from '../state/backup'
import { createDefaultState } from '../state/storage'
import type { Account, Follow } from '../types/koda'
import {
  buyCoin,
  finishedTrades,
  openPositions,
  resultOf,
  saveFollow,
  sellShare,
  setTargets,
  startOf,
  totalValue,
  writeOff,
} from './account'
import { ordersOf, placeOrder } from './orders'

// Thousands of random trades, prices and clicks. Whatever happens, the money
// has to add up. The same numbers come out every time, so a failure repeats.

/** A small random generator that starts from a number (mulberry32). */
function dice(seed: number) {
  let state = seed
  const roll = () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
  const pick = <T>(list: readonly T[]): T => list[Math.floor(roll() * list.length)]
  return { roll, pick }
}

const COINS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']
const WALLETS = ['w1', 'w2', 'w3']
const START = Date.UTC(2026, 11, 25)
/** The daily limits below look at one day, so rounds have to be apart. */
const ROUND_MS = 10 * 60_000

type Dice = ReturnType<typeof dice>

const makeFollow = (id: string, { roll, pick }: Dice): Follow => ({
  id,
  name: id,
  active: roll() < 0.9,
  sizeMode: pick(['fixed', 'balance', 'match']),
  sizeUsd: pick([1, 20, 50, 400]),
  sizePct: pick([1, 5, 60]),
  exitMode: pick(['mirror', 'mirror', 'manual']),
  takeProfitPct: pick([0, 30, 100]),
  stopLossPct: pick([0, 20, 50]),
  trailPct: pick([0, 15]),
  sellHalf: roll() < 0.5,
  restProfitPct: pick([0, 90]),
  maxMinutes: pick([0, 0, 45]),
  breakEvenPct: pick([0, 25]),
  maxDayBuys: pick([0, 0, 4]),
  maxLossUsd: pick([0, 0, 80]),
})

function makeNews(prices: Map<string, number>, count: number, now: number, luck: Dice) {
  const { roll, pick } = luck
  const quotes: LiveNews['quotes'] = {}
  for (const id of COINS) {
    const price = (prices.get(id) ?? pick([1e-9, 0.002, 1, 250])) * Math.exp((roll() - 0.5) * 1.2)
    prices.set(id, price)
    // Sometimes a price is missing, and sometimes a market is empty.
    if (roll() < 0.1) continue
    quotes[id] = {
      symbol: id,
      priceUsd: price,
      liquidityUsd: pick([null, 0, 50, 900, 40_000, 2_000_000]),
      marketCapUsd: pick([null, 60_000, 9_000_000]),
    }
  }
  const trades = Array.from({ length: Math.floor(roll() * 4) }, (_, i): SeenTrade => {
    const side = pick(['buy', 'buy', 'sell'] as const)
    return {
      side,
      mint: pick(COINS),
      tokenAmount: roll() * 1_000,
      paidUsd: roll() < 0.1 ? null : roll() * 900,
      ...(side === 'sell' && { share: pick([0.004, 0.2, 0.5, 0.97, 1]) }),
      followId: pick(WALLETS),
      signature: `s${count}-${i}`,
      happenedAt: now - pick([0, 1_000, 5 * 60_000]),
    }
  })
  return { trades, cursors: {}, quotes }
}

/** A click of yours, on something that may not even be there. */
function click(account: Account, count: number, now: string, { roll, pick }: Dice): Account {
  const mine = `own${count}`
  const coin = pick(COINS)
  const targets = {
    takeProfitPct: pick([0, 40]),
    stopLossPct: pick([0, 40]),
    sellHalf: roll() < 0.5,
    restProfitPct: pick([0, 90]),
  }
  const some = pick([...openPositions(account).map((item) => item.id), 'nothing'])
  switch (pick(['buy', 'sell', 'order', 'targets', 'lost', 'follow', 'wait'] as const)) {
    case 'buy':
      return buyCoin(account, mine, coin, pick([0.5, 1, 77.77, 5_000]), targets, now)
    case 'sell':
      return sellShare(account, some, pick([0, 0.25, 1 / 3, 0.999, 1]), now, 'you sold')
    case 'order':
      return placeOrder(account, { id: mine, coinId: coin, sizeUsd: pick([1, 60]), dropPct: pick([5, 60]) }, targets, now)
    case 'targets':
      return setTargets(account, some, targets)
    case 'lost':
      return roll() < 0.2 ? writeOff(account, some, now) : account
    case 'follow':
      return saveFollow(account, makeFollow(pick(WALLETS), { roll, pick }))
    default:
      return account
  }
}

function checkMoney(account: Account) {
  const { cashUsd, positions } = account
  const open = openPositions(account)
  const spent = open.reduce((sum, item) => sum + item.sizeUsd, 0)
  const made = positions.reduce((sum, item) => sum + (resultOf(item) ?? 0), 0)
  // Every dollar is in cash, in an open trade, or was won or lost.
  expect(cashUsd + spent - made).toBeCloseTo(startOf(account), 4)
  expect(cashUsd).toBeGreaterThan(-1e-6)
  expect(totalValue(account)).toBeGreaterThanOrEqual(0)
  expect(new Set(positions.map((item) => item.id)).size).toBe(positions.length)
  const parts = finishedTrades(positions).reduce((sum, item) => sum + item.resultUsd, 0)
  expect(parts).toBeCloseTo(made, 4)
}

/** Plays one game to its end, and says how many trades were finished. */
function play(seed: number): number {
  const luck = dice(seed)
  const { roll } = luck
  const prices = new Map<string, number>()
  const base = createDefaultState()
  const limits = roll() < 0.5
  const { rules } = base.practice
  let account = WALLETS.reduce<Account>(
    (current, id) => saveFollow(current, makeFollow(id, luck)),
    {
      ...base.practice,
      // Enough to keep playing after a few bad trades.
      startUsd: 20_000,
      cashUsd: 20_000,
      gapPct: luck.pick([0, 1, 20]),
      rules: {
        ...rules,
        skipUnsafe: false,
        skipRebuys: roll() < 0.3,
        // What they paid is random here, so nearly every price would look too high.
        maxChase: { on: false, amount: 20 },
        maxOpen: { on: limits, amount: 300 },
        keepCash: { on: limits, amount: 200 },
        dailyLoss: { on: limits, amount: 150 },
        lossStreak: { on: limits, amount: 5 },
        minLiquidity: { on: limits, amount: 500 },
      },
    },
  )
  for (let count = 0; count < 250; count += 1) {
    const now = START + count * ROUND_MS
    const at = new Date(now).toISOString()
    const before = account
    account = applyNews(account, makeNews(prices, count, now, luck), at)
    const copied = account.positions.filter(
      (item) => item.followId !== 'you' && !before.positions.some(({ id }) => id === item.id) && !item.id.includes('~'),
    )
    if (limits && copied.length > 0) {
      // Copies stop before your cash does. Your own clicks may go further.
      const waiting = ordersOf(before).length > 0
      if (!waiting) expect(account.cashUsd).toBeGreaterThan(200 - 1e-6)
    }
    account = click(account, count, at, luck)
    checkMoney(account)
  }
  // It has to come back from a file exactly as it was.
  const back = readBackup(JSON.stringify({ ...base, practice: account }), '')
  expect(back?.practice).toEqual(JSON.parse(JSON.stringify({ ...account, autopilot: false })))
  return finishedTrades(account.positions).length
}

it('never makes or loses a cent by itself, in forty random games', () => {
  let finished = 0
  for (let seed = 1; seed <= 40; seed += 1) finished += play(seed)
  // Otherwise the games were too quiet to prove anything.
  expect(finished).toBeGreaterThan(500)
})
