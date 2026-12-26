import { checkRange, DEFAULT_RULES, sameRules } from '../engine/rules'
import type {
  AmountRule,
  AmountRuleKey,
  AppState,
  RuleSet,
  TradeRules,
} from '../types/koda'
import { cleanText } from '../utils/clean'
import { isRules } from './storage'

// Rules as a short text that you can send to a friend. It holds no wallets, no
// trades and no money. A text from someone else is never used before you saw
// what is in it.

const START = 'koda1.'
/** A full set of rules with a long never list stays far below this. */
const MAX_CODE = 20_000
const MAX_NEVER = 200
const MAX_NAME = 24
export const MAX_SETS = 20

export type Setup = Pick<RuleSet, 'rules' | 'neverBuy'>

/** Only the settings koda knows, so nothing else travels along. */
function cleanRules(value: object): TradeRules {
  const known = { ...DEFAULT_RULES, ...value } as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(DEFAULT_RULES).map(([key, normal]) => {
      const rule = known[key]
      if (typeof normal !== 'object' || typeof rule !== 'object' || !rule) {
        return [key, rule]
      }
      const parts = rule as Record<string, unknown>
      return [
        key,
        Object.fromEntries(Object.keys(normal).map((name) => [name, parts[name]])),
      ]
    }),
  ) as unknown as TradeRules
}

const cleanNever = (value: unknown): string[] =>
  Array.isArray(value)
    ? [
        ...new Set(
          value
            .slice(0, MAX_NEVER)
            .map((name) => cleanText(name, 44).toLowerCase())
            .filter(Boolean),
        ),
      ]
    : []

export function makeSetup({ rules, neverBuy }: Setup): string {
  const text = JSON.stringify({
    rules: cleanRules(rules),
    neverBuy: cleanNever(neverBuy),
  })
  const bytes = new TextEncoder().encode(text)
  const letters = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')
  return (
    START +
    btoa(letters).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  )
}

/** Null when it is not a set of rules that koda could use. */
export function readSetup(code: string): Setup | null {
  const text = code.replace(/\s+/g, '')
  if (!text.startsWith(START) || text.length > MAX_CODE) return null
  try {
    const letters = atob(
      text.slice(START.length).replaceAll('-', '+').replaceAll('_', '/'),
    )
    const bytes = Uint8Array.from(letters, (letter) => letter.charCodeAt(0))
    const found: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (typeof found !== 'object' || found === null) return null
    const { rules: saved, neverBuy } = found as Record<string, unknown>
    if (typeof saved !== 'object' || saved === null) return null
    const rules = cleanRules(saved)
    if (!isRules(rules) || checkRange(rules) !== null) return null
    return { rules, neverBuy: cleanNever(neverBuy) }
  } catch {
    return null
  }
}

/** True when `next` allows more than `now` does. */
function isLooser(next: AmountRule, now: AmountRule, higherIsSafer: boolean) {
  if (!now.on) return false
  if (!next.on) return true
  return higherIsSafer ? next.amount < now.amount : next.amount > now.amount
}

/** Limits that keep a loss small, and which direction is the careful one. */
const GUARDS: { key: AmountRuleKey; name: string; higherIsSafer?: boolean }[] = [
  { key: 'minLiquidity', name: 'your lowest liquidity', higherIsSafer: true },
  { key: 'minMarketCap', name: 'your lowest total value', higherIsSafer: true },
  { key: 'maxChase', name: 'your limit for prices that already ran up' },
  { key: 'keepCash', name: 'the cash you keep back', higherIsSafer: true },
  { key: 'maxOpen', name: 'your limit for open trades' },
  { key: 'maxTrades', name: 'your limit for the number of trades' },
  { key: 'maxPerCoin', name: 'your limit for one coin' },
  { key: 'maxDayBuys', name: 'your limit for buys in a day' },
  { key: 'dailyLoss', name: 'your daily loss limit' },
  { key: 'lossStreak', name: 'your stop after losing trades' },
]

/** What other rules would switch off or loosen that protects you now. */
export function weakerThan(next: TradeRules, now: TradeRules): string[] {
  return [
    ...(now.skipUnsafe && !next.skipUnsafe
      ? ['the check for coins their maker controls']
      : []),
    ...GUARDS.filter(({ key, higherIsSafer = false }) =>
      isLooser(next[key], now[key], higherIsSafer),
    ).map(({ name }) => name),
  ]
}

export const setsOf = (state: AppState): RuleSet[] => state.ruleSets ?? []

/** Saves the rules under a name. The same name replaces the older set. */
export function saveSet(state: AppState, name: string, setup: Setup): AppState {
  const clean = cleanText(name, MAX_NAME).toLowerCase()
  const others = setsOf(state).filter((item) => item.name !== clean)
  if (!clean || others.length >= MAX_SETS) return state
  const { rules, neverBuy } = setup
  return { ...state, ruleSets: [{ name: clean, rules, neverBuy }, ...others] }
}

export const removeSet = (state: AppState, name: string): AppState => ({
  ...state,
  ruleSets: setsOf(state).filter((item) => item.name !== name),
})

/** The rules replace yours. Coins on your never list always stay on it. */
export const applySetup = <T extends Setup>(account: T, setup: Setup): T => ({
  ...account,
  rules: setup.rules,
  neverBuy: [...new Set([...account.neverBuy, ...setup.neverBuy])],
})

export const isInUse = (setup: Setup, account: Setup) =>
  sameRules(setup.rules, account.rules) &&
  setup.neverBuy.every((name) => account.neverBuy.includes(name))
