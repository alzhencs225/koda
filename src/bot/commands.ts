import {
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
import { fetchQuotes } from '../live/services'
import { REPORT_SIZE_USD, studyWallet } from '../live/peekWallet'
import type { Account, AppState } from '../types/koda'
import { formatSignedUsd, formatUsd, shortAddress } from '../utils/format'
import { isSolanaAddress, parseAmount } from '../utils/validation'

// What you can write to the bot in Telegram. It is paper money only, so the
// worst a wrong message can do is spoil your practice.

export const COMMANDS = [
  { command: 'status', description: 'how your paper account is doing' },
  { command: 'trades', description: 'your open trades' },
  { command: 'traders', description: 'who you copy' },
  { command: 'sell', description: 'sell bonk, or sell all' },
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
  if (open.length === 0) return 'nothing open.'
  const lines = open.slice(0, MAX_LISTED).map((item) => {
    const change = saleValue(account, item) - item.sizeUsd
    return `${item.symbol}: ${formatUsd(item.sizeUsd)} in, ${formatSignedUsd(change)}, from ${item.traderName}`
  })
  const more = open.length - lines.length
  return [...lines, ...(more > 0 ? [`and ${more} more.`] : [])].join('\n')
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
