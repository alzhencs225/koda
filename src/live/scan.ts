import type { CoinQuote } from './services'
import { cleanAmount, cleanDate, cleanNumber, cleanText } from '../utils/clean'
import { isSolanaAddress } from '../utils/validation'
import { getJson, POOLS_URL, symbolOf } from './services'

// Finds coins that are moving on Solana right now, with charts and buyers.
// The lists come from Jupiter in a single request. GeckoTerminal has the charts
// and the buyers, and steps in for the lists. It allows only a few requests a
// minute, so koda asks it as little as possible.

const API = 'https://api.geckoterminal.com/api/v2/networks/solana'
const LISTS_API = 'https://api.jup.ag/tokens/v2'
/** The free service allows few requests, so answers are reused for a while. */
const FRESH_MS = 45_000
const STALE_MS = 5 * 60_000

/** Coins with less than this are too easy to push up. */
const GAINER_MIN_LIQUIDITY_USD = 10_000
const GAINER_MIN_VOLUME_USD = 50_000
const GAINER_PAGES = [1, 2, 3]

export const SCANS = [
  {
    id: 'gainers',
    label: 'biggest rises today',
    list: 'toptrending/24h?limit=100',
    path: 'trending_pools?duration=24h',
  },
  {
    id: 'hot',
    label: 'most active this hour',
    list: 'toptrending/1h?limit=20',
    path: 'trending_pools?duration=1h',
  },
  {
    id: 'day',
    label: 'most traded today',
    list: 'toptraded/24h?limit=20',
    path: 'trending_pools?duration=24h',
  },
  {
    id: 'new',
    label: 'just launched',
    list: 'recent',
    path: 'new_pools?page=1',
  },
] as const

export type ScanId = (typeof SCANS)[number]['id']

export interface ScannedCoin {
  /** The coin's mint address. */
  id: string
  /** The market the numbers come from, when it is known. */
  pool?: string
  name: string
  quote: CoinQuote
  /** Percent. Null when the coin is too young to know. */
  change1h: number | null
  change24h: number | null
  volume24hUsd: number
  buys1h: number
  sells1h: number
  launchedAt: string | null
}

/** One bar of a price chart. */
export interface Candle {
  /** Seconds since 1970. */
  at: number
  open: number
  high: number
  low: number
  close: number
  volumeUsd: number
}

export interface Buyer {
  wallet: string
  spentUsd: number
  buys: number
  at: string
}

type Text = string | null | undefined

interface PoolAnswer {
  attributes: {
    address: string
    base_token_price_usd?: Text
    market_cap_usd?: Text
    fdv_usd?: Text
    reserve_in_usd?: Text
    pool_created_at?: Text
    price_change_percentage?: Record<string, Text>
    volume_usd?: Record<string, Text>
    transactions?: Record<string, { buys?: number; sells?: number }>
  }
  relationships?: { base_token?: { data?: { id?: string } } }
}

interface TokenAnswer {
  id: string
  attributes: { address: string; name?: string; symbol?: string }
}

interface TradeAnswer {
  attributes: {
    kind?: string
    tx_from_address?: string
    volume_in_usd?: string
    block_timestamp?: string
  }
}

interface Saved {
  at: number
  answer: unknown
}

const answers = new Map<string, Saved>()
const waiting = new Map<string, Promise<unknown>>()

/** Kept in memory only, because it shows which coins you looked at. */
function recall(path: string): Saved | null {
  const saved = answers.get(path)
  return saved && Date.now() - saved.at < STALE_MS ? saved : null
}

function remember(path: string, answer: unknown) {
  for (const old of answers.keys()) if (!recall(old)) answers.delete(old)
  answers.set(path, { at: Date.now(), answer })
}

async function ask<T>(path: string): Promise<T> {
  const saved = recall(path)
  if (saved && Date.now() - saved.at < FRESH_MS) return saved.answer as T

  // Two parts of a page that ask the same thing share one request.
  let request = waiting.get(path)
  if (!request) {
    const url = path.startsWith('https://') ? path : `${API}/${path}`
    request = getJson(url).finally(() => waiting.delete(path))
    waiting.set(path, request)
  }
  try {
    const answer = await request
    remember(path, answer)
    return answer as T
  } catch (error) {
    // Slightly old is better than nothing while the service is busy.
    if (saved) return saved.answer as T
    throw error
  }
}

/** Turns an answer into coins. A coin with several markets is listed once. */
export function readScan(answer: {
  data?: PoolAnswer[]
  included?: TokenAnswer[]
}): ScannedCoin[] {
  const tokens = new Map(answer.included?.map((token) => [token.id, token]))
  const coins = new Map<string, ScannedCoin>()
  for (const { attributes, relationships } of answer.data ?? []) {
    const token = tokens.get(relationships?.base_token?.data?.id ?? '')
    const priceUsd = cleanAmount(attributes.base_token_price_usd)
    const id = token?.attributes.address
    if (!token || !id || !isSolanaAddress(id) || !priceUsd) continue
    if (coins.has(id)) continue

    const change = attributes.price_change_percentage ?? {}
    const lastHour = attributes.transactions?.h1
    coins.set(id, {
      id,
      pool: attributes.address,
      name: cleanText(token.attributes.name, 40).toLowerCase(),
      quote: {
        symbol: symbolOf(token.attributes.symbol),
        priceUsd,
        liquidityUsd: cleanAmount(attributes.reserve_in_usd),
        marketCapUsd:
          cleanAmount(attributes.market_cap_usd) ??
          cleanAmount(attributes.fdv_usd),
      },
      change1h: cleanNumber(change.h1),
      change24h: cleanNumber(change.h24),
      volume24hUsd: cleanAmount(attributes.volume_usd?.h24) ?? 0,
      buys1h: cleanAmount(lastHour?.buys) ?? 0,
      sells1h: cleanAmount(lastHour?.sells) ?? 0,
      launchedAt: cleanDate(attributes.pool_created_at),
    })
  }
  return [...coins.values()]
}

/** The biggest risers of the day that people can really buy and sell. */
export function pickGainers(coins: ScannedCoin[]): ScannedCoin[] {
  const seen = new Set<string>()
  return coins
    .filter((coin) => {
      if (seen.has(coin.id)) return false
      seen.add(coin.id)
      return (
        (coin.change24h ?? 0) > 0 &&
        (coin.quote.liquidityUsd ?? 0) >= GAINER_MIN_LIQUIDITY_USD &&
        coin.volume24hUsd >= GAINER_MIN_VOLUME_USD &&
        // Without a single sale, the price says very little.
        coin.sells1h > 0
      )
    })
    .sort((a, b) => (b.change24h ?? 0) - (a.change24h ?? 0))
}

interface ListStats {
  priceChange?: unknown
  buyVolume?: unknown
  sellVolume?: unknown
  numBuys?: unknown
  numSells?: unknown
}

/** What Jupiter should say. Nothing in it is trusted. */
interface ListedCoin {
  id?: unknown
  name?: unknown
  symbol?: unknown
  usdPrice?: unknown
  liquidity?: unknown
  mcap?: unknown
  fdv?: unknown
  createdAt?: unknown
  firstPool?: { createdAt?: unknown }
  stats1h?: ListStats
  stats24h?: ListStats
}

/** Turns one of Jupiter's lists into coins. */
export function readList(answer: unknown): ScannedCoin[] {
  if (!Array.isArray(answer)) throw new Error('the list was unclear')
  return (answer as ListedCoin[]).flatMap((coin) => {
    const { id, stats1h, stats24h } = coin
    const priceUsd = cleanAmount(coin.usdPrice)
    if (typeof id !== 'string' || !isSolanaAddress(id) || !priceUsd) return []
    return [
      {
        id,
        name: cleanText(coin.name, 40).toLowerCase(),
        quote: {
          symbol: symbolOf(coin.symbol),
          priceUsd,
          liquidityUsd: cleanAmount(coin.liquidity),
          marketCapUsd: cleanAmount(coin.mcap) ?? cleanAmount(coin.fdv),
        },
        change1h: cleanNumber(stats1h?.priceChange),
        change24h: cleanNumber(stats24h?.priceChange),
        volume24hUsd:
          (cleanAmount(stats24h?.buyVolume) ?? 0) +
          (cleanAmount(stats24h?.sellVolume) ?? 0),
        buys1h: cleanAmount(stats1h?.numBuys) ?? 0,
        sells1h: cleanAmount(stats1h?.numSells) ?? 0,
        launchedAt:
          cleanDate(coin.firstPool?.createdAt) ?? cleanDate(coin.createdAt),
      },
    ]
  })
}

export async function scanCoins(id: ScanId): Promise<ScannedCoin[]> {
  const { list } = SCANS.find((scan) => scan.id === id)!
  try {
    const coins = readList(await ask(`${LISTS_API}/${list}`))
    if (coins.length > 0) return id === 'gainers' ? pickGainers(coins) : coins
  } catch {
    // Jupiter is busy, so ask the other service.
  }
  return scanPools(id)
}

async function scanPools(id: ScanId): Promise<ScannedCoin[]> {
  if (id === 'gainers') {
    const pages = await Promise.allSettled(
      GAINER_PAGES.map((page) =>
        ask<Parameters<typeof readScan>[0]>(
          `trending_pools?duration=24h&page=${page}&include=base_token`,
        ),
      ),
    )
    const found = pages.flatMap((page) =>
      page.status === 'fulfilled' ? readScan(page.value) : [],
    )
    // One busy page is fine. Nothing at all is a failure.
    if (found.length === 0) throw new Error('the scanner is busy')
    return pickGainers(found)
  }
  const { path } = SCANS.find((scan) => scan.id === id)!
  return readScan(await ask(`${path}&include=base_token`))
}

export const RANGES = [
  { id: '1h', label: '1h', path: 'minute?aggregate=1&limit=60' },
  { id: '6h', label: '6h', path: 'minute?aggregate=5&limit=72' },
  { id: '1d', label: '1d', path: 'minute?aggregate=15&limit=96' },
  { id: '1w', label: '1w', path: 'hour?aggregate=4&limit=42' },
] as const

export type RangeId = (typeof RANGES)[number]['id']

/** Oldest first. */
export function readCandles(answer: {
  data?: { attributes?: { ohlcv_list?: number[][] } }
}): Candle[] {
  return (answer.data?.attributes?.ohlcv_list ?? [])
    .filter((bar) => bar.length >= 6 && bar.every(Number.isFinite))
    .map(([at, open, high, low, close, volumeUsd]) => ({
      at,
      open,
      high,
      low,
      close,
      volumeUsd,
    }))
    .sort((a, b) => a.at - b.at)
}

export async function fetchCandles(
  pool: string,
  range: RangeId,
): Promise<Candle[]> {
  const { path } = RANGES.find((item) => item.id === range)!
  return readCandles(await ask(`pools/${pool}/ohlcv/${path}&token=base`))
}

/** The bars the chart service has, in minutes, from fine to rough. */
const BARS = [
  { minutes: 1, path: 'minute?aggregate=1' },
  { minutes: 5, path: 'minute?aggregate=5' },
  { minutes: 15, path: 'minute?aggregate=15' },
  { minutes: 60, path: 'hour?aggregate=1' },
  { minutes: 240, path: 'hour?aggregate=4' },
]
const MOST_BARS = 1000

/** The finest bars that reach from one moment to another in one request. */
export function pastPath(fromMs: number, toMs: number): string {
  const minutes = Math.max(0, toMs - fromMs) / 60_000
  const bar =
    BARS.find((item) => minutes / item.minutes + 2 <= MOST_BARS) ??
    BARS[BARS.length - 1]
  const limit = Math.min(MOST_BARS, Math.ceil(minutes / bar.minutes) + 2)
  const before = Math.ceil(toMs / 1000) + bar.minutes * 60
  return `${bar.path}&limit=${limit}&before_timestamp=${before}`
}

/** The prices between two moments in the past, oldest first. */
export const fetchPast = async (
  pool: string,
  fromMs: number,
  toMs: number,
): Promise<Candle[]> =>
  readCandles(
    await ask(`pools/${pool}/ohlcv/${pastPath(fromMs, toMs)}&token=base`),
  )

interface Market {
  pairAddress?: string
  baseToken?: { address?: string }
  liquidity?: { usd?: number }
}

export function deepestPool(markets: Market[], mint: string): string | null {
  const own = markets
    .filter((market) => market.pairAddress && market.baseToken?.address === mint)
    .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))
  return own[0]?.pairAddress ?? null
}

/** The market with the most money in it for a coin, or null without one. */
export async function findPool(mint: string): Promise<string | null> {
  const markets = await ask<unknown>(`${POOLS_URL}/${mint}`)
  const pool = Array.isArray(markets) ? deepestPool(markets, mint) : null
  return pool && isSolanaAddress(pool) ? pool : null
}

/** Who bought lately, biggest spender first. */
export function readBuyers(answer: { data?: TradeAnswer[] }): Buyer[] {
  const buyers = new Map<string, Buyer>()
  for (const { attributes } of answer.data ?? []) {
    const wallet = attributes.tx_from_address
    const spent = cleanAmount(attributes.volume_in_usd)
    if (attributes.kind !== 'buy' || spent === null) continue
    if (!wallet || !isSolanaAddress(wallet)) continue
    const known = buyers.get(wallet)
    const at = cleanDate(attributes.block_timestamp) ?? ''
    buyers.set(wallet, {
      wallet,
      spentUsd: (known?.spentUsd ?? 0) + spent,
      buys: (known?.buys ?? 0) + 1,
      at: known && known.at > at ? known.at : at,
    })
  }
  return [...buyers.values()].sort((a, b) => b.spentUsd - a.spentUsd)
}

export interface PoolTrade {
  wallet: string
  side: 'buy' | 'sell'
  usd: number
}

/** The latest trades of one market, from everyone. */
export function readPoolTrades(answer: { data?: TradeAnswer[] }): PoolTrade[] {
  return (answer.data ?? []).flatMap(({ attributes }) => {
    const { kind, tx_from_address: wallet } = attributes
    const usd = cleanAmount(attributes.volume_in_usd)
    if ((kind !== 'buy' && kind !== 'sell') || usd === null) return []
    if (!wallet || !isSolanaAddress(wallet)) return []
    return [{ wallet, side: kind, usd }]
  })
}

export async function fetchTrades(pool: string): Promise<PoolTrade[]> {
  return readPoolTrades(await ask(`pools/${pool}/trades`))
}

export async function fetchBuyers(pool: string): Promise<Buyer[]> {
  return readBuyers(await ask(`pools/${pool}/trades`))
}
