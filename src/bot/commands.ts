import {
  buyCoin,
  checkOwnBuy,
  DEAD_LIQUIDITY_USD,
  firstFollow,
  openPositions,
  removeFollow,
  resultOf,
  saleValue,
  saveFollow,
  sellShare,
  STARTING_CASH_USD,
  totalValue,
  withPrice,
} from '../engine/account'
import { cancelOrder, ordersOf, placeOrder } from '../engine/orders'
import { fetchQuotes } from '../live/services'
import { REPORT_SIZE_USD, studyWallet } from '../live/peekWallet'
import type { Account, AppState } from '../types/koda'
import {
  formatPrice,
  formatSignedUsd,
  formatUsd,
  shortAddress,
} from '../utils/format'
import { isSolanaAddress, parseAmount } from '../utils/validation'

// What you can write to the bot in Telegram. It is paper money only, so the
// worst a wrong message can do is spoil your practice.

export const COMMANDS = [
  { command: 'status', description: 'how your paper account is doing' },
  { command: 'trades', description: 'your open trades' },
  { command: 'traders', description: 'who you copy' },
  { command: 'buy', description: 'buy <coin address> [dollars], add -10% to wait for a fall' },
  { command: 'sell', description: 'sell bonk, or sell all' },
  { command: 'cancel', description: 'drop every order that still waits' },
  { command: 'copy', description: 'copy <wallet address> [dollars per trade]' },
  { command: 'stop', description: 'stop copying <name or address>' },
  { command: 'report', description: 'how good is <wallet address>?' },
  { command: 'pause', description: 'no new buys from anyone' },
  { command: 'resume', description: 'copy everyone again' },
  { command: 'help', description: 'show this list' },
]

const FIRST_SIZE_USD = 50
const LOOK_BACK = 250
/** A phone screen is small. */
const MAX_LISTED = 15

export interface Answer {
  /** The changed account, or the same one. */
  practice: Account
  text: string
}

const NEED_ADDRESS = 'add a solana wallet address, 32 to 44 letters and numbers.'

export function help(): string {
  return COMMANDS.map((item) => `/${item.command}: ${item.description}`).join('\n')
}

/** "/Sell@my_bot bonk" -> { name: 'sell', words: ['bonk'] } */
export function readCommand(text: string): { name: string; words: string[] } {
  const [first = '', ...words] = text.trim().split(/\s+/)
  return { name: first.replace(/^\//, '').split('@')[0].toLowerCase(), words }
}

function status(account: Account): string {
  const value = totalValue(account)
  const results = account.positions.flatMap((item) => resultOf(item) ?? [])
  const wins = results.filter((result) => result > 0).length
  const copying = account.follows.filter((follow) => follow.active).length
  return [
    `paper account: ${formatUsd(value)} (${formatSignedUsd(value - STARTING_CASH_USD)})`,
    `cash: ${formatUsd(account.cashUsd)}`,
    `open trades: ${openPositions(account).length}`,
    `finished: ${results.length === 0 ? 'none yet' : `${wins} of ${results.length} won`}`,
    `copying: ${copying} of ${account.follows.length} traders`,
  ].join('\n')
}

function listTrades(account: Account): string {
  const open = openPositions(account)
  const waiting = ordersOf(account).map(
    (order) =>
      `waiting: ${order.symbol}, ${formatUsd(order.sizeUsd)} at ${formatPrice(order.priceUsd)}`,
  )
  if (open.length + waiting.length === 0) return 'nothing open.'
  const lines = open.slice(0, MAX_LISTED).map((item) => {
    const change = saleValue(account, item) - item.sizeUsd
    return `${item.symbol}: ${formatUsd(item.sizeUsd)} in, ${formatSignedUsd(change)}, from ${item.traderName}`
  })
  const more = open.length - lines.length
  return [
    ...lines,
    ...(more > 0 ? [`and ${more} more.`] : []),
    ...waiting,
  ].join('\n')
}

function listTraders(account: Account): string {
  if (account.follows.length === 0) return 'you copy nobody yet. try /copy.'
  return account.follows
    .map(({ name, active, id }) => {
      const short = shortAddress(id)
      const who = name === short ? name : `${name} (${short})`
      return active ? who : `${who}, paused`
    })
    .join('\n')
}

/** The same targets the website starts with. */
const BUY_TARGETS = { takeProfitPct: 0, stopLossPct: 50 }

async function buy(account: Account, words: string[], now: string): Promise<Answer> {
  const same = (text: string) => ({ practice: account, text })
  const [address = '', ...rest] = words
  if (!isSolanaAddress(address)) return same('add the address of a coin, 32 to 44 letters and numbers.')
  const fall = rest.find((word) => word.endsWith('%'))
  const size = rest.find((word) => !word.endsWith('%'))
  const sizeUsd = size === undefined ? FIRST_SIZE_USD : parseAmount(size)
  const dropPct = fall === undefined ? null : parseAmount(fall.replace('-', ''))
  if (sizeUsd === null || rest.length > 2) return same('try /buy ADDRESS 20, or /buy ADDRESS 20 -10%.')
  if (fall !== undefined && (dropPct === null || dropPct <= 0 || dropPct >= 100)) {
    return same('the fall has to be from 1 to 99 percent.')
  }
  const problem = checkOwnBuy(account, sizeUsd)
  if (problem) return same(problem)

  const quote = (await fetchQuotes([address]))[address]
  if (!quote) return same('no price for that coin right now, so nothing was bought.')
  if (quote.liquidityUsd !== null && quote.liquidityUsd < DEAD_LIQUIDITY_USD) {
    return same('there is almost no money left in its market, so you could not sell it again.')
  }
  const coins = {
    ...account.coins,
    [address]: withPrice(account.coins[address], quote),
  }
  const id = `own-${crypto.randomUUID()}`
  const ready = { ...account, coins }
  if (dropPct === null) {
    return {
      practice: buyCoin(ready, id, address, sizeUsd, BUY_TARGETS, now),
      text: `bought ${quote.symbol} for ${formatUsd(sizeUsd)} of paper money at ${formatPrice(quote.priceUsd)}. it sells at -50%.`,
    }
  }
  const practice = placeOrder(ready, { id, coinId: address, sizeUsd, dropPct }, BUY_TARGETS, now)
  const order = ordersOf(practice).find((item) => item.id === id)
  if (!order) return same('you already have too many orders waiting.')
  return {
    practice,
    text: `waiting. buys ${quote.symbol} for ${formatUsd(sizeUsd)} at ${formatPrice(order.priceUsd)} or lower.`,
  }
}

function cancelAll(account: Account): Answer {
  const orders = ordersOf(account)
  return {
    practice: orders.reduce((current, { id }) => cancelOrder(current, id), account),
    text: orders.length === 0 ? 'no orders were waiting.' : `dropped ${orders.length} waiting ${orders.length === 1 ? 'order' : 'orders'}.`,
  }
}

async function sell(account: Account, words: string[], now: string): Promise<Answer> {
  const wanted = words.join(' ').toLowerCase()
  if (wanted === '') {
    return { practice: account, text: 'say which one, such as /sell bonk or /sell all.' }
  }
  const chosen = openPositions(account).filter(
    (item) =>
      wanted === 'all' ||
      item.symbol.toLowerCase() === wanted ||
      item.coinId.toLowerCase() === wanted,
  )
  if (chosen.length === 0) {
    return { practice: account, text: 'you hold no coin like that. see /trades.' }
  }

  // The last price may be old, so ask first.
  const quotes = await fetchQuotes([...new Set(chosen.map((item) => item.coinId))])
  const coins = { ...account.coins }
  for (const [mint, quote] of Object.entries(quotes)) {
    coins[mint] = withPrice(coins[mint], quote)
  }
  const priced = chosen.filter((item) => quotes[item.coinId])
  if (priced.length === 0) {
    return { practice: account, text: 'no fresh price right now, so nothing was sold.' }
  }
  const practice = priced.reduce(
    (current, item) => sellShare(current, item.id, 1, now, 'you sold it'),
    { ...account, coins },
  )
  const sold = new Set(priced.map((item) => item.id))
  const result = practice.positions
    .filter((item) => sold.has(item.id))
    .reduce((sum, item) => sum + (resultOf(item) ?? 0), 0)
  const left = chosen.length - priced.length
  return {
    practice,
    text: `sold ${priced.length} paper ${priced.length === 1 ? 'trade' : 'trades'}: ${formatSignedUsd(result)}.${left > 0 ? ` ${left} had no price and stay open.` : ''}`,
  }
}

function copy(account: Account, [address = '', size]: string[]): Answer {
  const same = (text: string) => ({ practice: account, text })
  if (!isSolanaAddress(address)) return same(NEED_ADDRESS)
  if (account.follows.some((follow) => follow.id === address)) {
    return same('you already copy this wallet.')
  }
  const sizeUsd = size === undefined ? FIRST_SIZE_USD : parseAmount(size)
  if (sizeUsd === null || sizeUsd < 1) return same('the amount has to be $1 or more.')
  const follow = firstFollow(address, shortAddress(address), sizeUsd)
  return {
    practice: saveFollow(account, follow),
    text: `copying ${follow.name} with ${formatUsd(sizeUsd)} of paper money per trade. your rules still decide.`,
  }
}

function stopCopying(account: Account, words: string[]): Answer {
  const wanted = words.join(' ').toLowerCase()
  const found = account.follows.filter(
    ({ id, name }) => id.toLowerCase() === wanted || name.toLowerCase() === wanted,
  )
  if (found.length !== 1) {
    const text =
      found.length === 0
        ? 'you copy nobody with that name. see /traders.'
        : 'more than one has that name. use the address.'
    return { practice: account, text }
  }
  return {
    practice: removeFollow(account, found[0].id),
    text: `stopped copying ${found[0].name}. open trades stay, and are yours to sell.`,
  }
}

function setActive(account: Account, active: boolean): Answer {
  return {
    practice: {
      ...account,
      follows: account.follows.map((follow) => ({ ...follow, active })),
    },
    text: active
      ? 'copying everyone again.'
      : 'paused. no new buys. your open trades are still watched.',
  }
}

/** Reports take a while and change nothing, so they run next to the rest. */
export async function report(rpcUrl: string, words: string[]): Promise<string> {
  const [address = ''] = words
  if (!isSolanaAddress(address)) return NEED_ADDRESS
  try {
    const found = await studyWallet(rpcUrl, address, { lookBack: LOOK_BACK })
    if (found.rounds.length === 0) return 'no trades to judge in their last transactions.'
    return [
      `${shortAddress(address)}: ${found.verdict}`,
      `${found.won} of ${found.finished} coins won`,
      `copying all ${found.rounds.length} coins with $${REPORT_SIZE_USD} each: ${formatSignedUsd(found.copyUsd)}`,
      ...found.warnings.map((warning) => `⚠️ ${warning}`),
      'the past does not say what comes next.',
    ].join('\n')
  } catch {
    return 'could not read that wallet right now. try again in a minute.'
  }
}

/** Does what a message asks, and says what happened. */
export async function answer(
  { practice }: AppState,
  text: string,
  now: string,
): Promise<Answer> {
  const { name, words } = readCommand(text)
  switch (name) {
    case 'status':
      return { practice, text: status(practice) }
    case 'trades':
      return { practice, text: listTrades(practice) }
    case 'traders':
      return { practice, text: listTraders(practice) }
    case 'buy':
      return buy(practice, words, now)
    case 'cancel':
      return cancelAll(practice)
    case 'sell':
      return sell(practice, words, now)
    case 'copy':
      return copy(practice, words)
    case 'stop':
      return stopCopying(practice, words)
    case 'pause':
      return setActive(practice, false)
    case 'resume':
      return setActive(practice, true)
    default:
      return { practice, text: help() }
  }
}
