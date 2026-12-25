import { YOU } from '../engine/account'
import type { Account, ActivityItem } from '../types/koda'
import {
  formatCompactUsd,
  formatPrice,
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
} from '../utils/format'
import type { ScannedCoin } from '../live/scan'
import type { MakeLink } from './links'

// Turns what happened into messages, and sends them to Discord or Telegram.

/** Discord allows 2,000 letters in a message, Telegram a bit more. */
const MAX_LENGTH = 1_900
const TIMEOUT_MS = 12_000

export interface Channels {
  discordWebhook?: string
  telegramToken?: string
  telegramChat?: string
}

/** What is in the account now and was not there before. Oldest first. */
export function newActivity(before: Account, after: Account): ActivityItem[] {
  const known = new Set(before.activity.map((item) => item.id))
  return after.activity.filter((item) => !known.has(item.id)).reverse()
}

/** One line per event. "paper" keeps it clear that no real money moved. */
export function describeActivity(
  item: ActivityItem,
  link?: MakeLink,
  coinId?: string,
): string {
  const why = item.reasons.map((reason) => reason.text).join('. ')
  if (item.outcome === 'copied') {
    return `🟢 paper buy: ${item.symbol} for ${formatUsd(item.amountUsd)}, ${item.traderName === YOU ? why : `copying ${item.traderName}`}${link && coinId ? `\n   buy it too: ${link(`market/${coinId}`)}` : ''}`
  }
  if (item.outcome === 'sold') {
    const result = item.resultUsd ?? 0
    return `${result < 0 ? '🔴' : '💰'} paper sell: ${item.symbol}, ${formatSignedUsd(result)}. ${why}${link ? `\n   sell yours: ${link('autopilot')}` : ''}`
  }
  return `⏭️ skipped ${item.symbol} from ${item.traderName}. ${why}`
}

/** "👥 3 of your traders bought it in the last hour", or nothing for one. */
export function describeAgreement(account: Account, coinId: string): string {
  const agreed = new Set(
    account.sightings
      .filter((item) => item.coinId === coinId)
      .map((item) => item.followId),
  ).size
  return agreed < 2 ? '' : `\n   👥 ${agreed} of your traders bought it in the last hour`
}

export function describeCoin(coin: ScannedCoin, link: MakeLink): string {
  const { symbol, priceUsd, liquidityUsd } = coin.quote
  return [
    `🔎 ${symbol} is moving: ${formatPrice(priceUsd)}`,
    coin.change1h === null
      ? null
      : `${formatSignedPercent(coin.change1h)} in an hour`,
    liquidityUsd === null ? null : `${formatCompactUsd(liquidityUsd)} liquidity`,
    link(`market/${coin.id}`),
  ]
    .filter(Boolean)
    .join(', ')
}

/** Joins lines into as few messages as possible. */
export function toMessages(lines: string[]): string[] {
  const messages: string[] = []
  for (const line of lines) {
    const short = line.slice(0, MAX_LENGTH)
    const last = messages[messages.length - 1]
    if (last !== undefined && last.length + short.length < MAX_LENGTH) {
      messages[messages.length - 1] = `${last}\n${short}`
    } else {
      messages.push(short)
    }
  }
  return messages
}

async function post(name: string, url: string, body: object): Promise<void> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    // The original error can contain the address, which is a secret.
    throw new Error(`${name} could not be reached`)
  }
  if (!response.ok) throw new Error(`${name} answered ${response.status}`)
}

/** Sends to every channel that is set up. Returns what went wrong. */
export async function sendAlert(
  { discordWebhook, telegramToken, telegramChat }: Channels,
  text: string,
): Promise<string[]> {
  const jobs: Promise<void>[] = []
  if (discordWebhook) {
    jobs.push(
      post('discord', discordWebhook, {
        content: text,
        // Anyone can name a coin @everyone, so never ping people.
        allowed_mentions: { parse: [] },
      }),
    )
  }
  if (telegramToken && telegramChat) {
    jobs.push(
      post(
        'telegram',
        `https://api.telegram.org/bot${telegramToken}/sendMessage`,
        {
          chat_id: telegramChat,
          text,
          link_preview_options: { is_disabled: true },
        },
      ),
    )
  }
  const results = await Promise.allSettled(jobs)
  return results.flatMap((result) =>
    result.status === 'rejected' ? [(result.reason as Error).message] : [],
  )
}
