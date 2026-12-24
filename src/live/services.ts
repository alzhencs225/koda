import type { Coin } from '../types/koda'
import type { SolanaTransaction } from './readTrades'

// The two outside services that live mode talks to.

/** A free public Solana connection that browsers may use. */
export const PUBLIC_RPC_URL = 'https://solana-rpc.publicnode.com'

const PRICE_URL = 'https://api.dexscreener.com/tokens/v1/solana'
const POOLS_URL = 'https://api.dexscreener.com/token-pairs/v1/solana'
const SEARCH_URL = 'https://api.dexscreener.com/latest/dex/search'
const MAX_COINS_PER_REQUEST = 30
const TIMEOUT_MS = 12_000

async function getJson(url: string, options?: RequestInit): Promise<unknown> {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status === 429) throw new Error('too many requests')
  if (!response.ok) throw new Error(`the service answered ${response.status}`)
  return response.json()
}

async function rpc<T>(
  url: string,
  method: string,
  params: unknown[],
): Promise<T> {
  const answer = (await getJson(url || PUBLIC_RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })) as { result?: T; error?: { message?: string } }
  if (answer.error || answer.result === undefined) {
    throw new Error(answer.error?.message ?? 'the answer was empty')
  }
  return answer.result
}

export interface SignatureInfo {
  signature: string
  err: unknown
  blockTime?: number | null
}

/** Newest first. With "until", only what came after that transaction. */
export function fetchSignatures(
  rpcUrl: string,
  wallet: string,
  limit: number,
  until?: string,
): Promise<SignatureInfo[]> {
  return rpc(rpcUrl, 'getSignaturesForAddress', [
    wallet,
    { limit, commitment: 'confirmed', ...(until && { until }) },
  ])
}

export function fetchTransaction(
  rpcUrl: string,
  signature: string,
): Promise<SolanaTransaction | null> {
  return rpc(rpcUrl, 'getTransaction', [
    signature,
    {
      encoding: 'jsonParsed',
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 1,
    },
  ])
}

export type CoinQuote = Omit<Coin, 'trail'>

interface Pair {
  chainId?: string
  baseToken?: { address?: string; symbol?: string }
  priceUsd?: string
  liquidity?: { usd?: number }
  marketCap?: number
  fdv?: number
}

/** Picks the deepest market for each coin. */
export function readQuotes(pairs: Pair[]): Record<string, CoinQuote> {
  const quotes: Record<string, CoinQuote> = {}
  for (const pair of pairs) {
    if (pair.chainId && pair.chainId !== 'solana') continue
    const mint = pair.baseToken?.address
    const priceUsd = Number(pair.priceUsd)
    if (!mint || !Number.isFinite(priceUsd) || priceUsd <= 0) continue

    const liquidityUsd = pair.liquidity?.usd ?? null
    const best = quotes[mint]
    if (best && (best.liquidityUsd ?? 0) >= (liquidityUsd ?? 0)) continue
    quotes[mint] = {
      symbol: pair.baseToken?.symbol?.slice(0, 16).toLowerCase() || 'unnamed',
      priceUsd,
      liquidityUsd,
      marketCapUsd: pair.marketCap ?? pair.fdv ?? null,
    }
  }
  return quotes
}

/** Coins without a known price are left out of the answer. */
export async function fetchQuotes(
  mints: string[],
): Promise<Record<string, CoinQuote>> {
  const quotes: Record<string, CoinQuote> = {}
  for (let i = 0; i < mints.length; i += MAX_COINS_PER_REQUEST) {
    const group = mints.slice(i, i + MAX_COINS_PER_REQUEST)
    const pairs = await getJson(`${PRICE_URL}/${group.join(',')}`)
    if (Array.isArray(pairs)) Object.assign(quotes, readQuotes(pairs))
  }

  // The group answer has one pool per coin, and it can be an abandoned launch
  // pool with a wrong price. Those have no liquidity, so check all the pools.
  const unsure = Object.keys(quotes).filter(
    (mint) => quotes[mint].liquidityUsd === null,
  )
  await Promise.all(
    unsure.map(async (mint) => {
      const pairs = await getJson(`${POOLS_URL}/${mint}`)
      if (!Array.isArray(pairs)) return
      quotes[mint] = readQuotes(pairs)[mint] ?? quotes[mint]
    }),
  )
  return quotes
}

/** Finds Solana coins by name or address. Different coins can share a name. */
export async function searchCoins(
  text: string,
): Promise<Record<string, CoinQuote>> {
  const query = new URLSearchParams({ q: text })
  const answer = (await getJson(`${SEARCH_URL}?${query}`)) as {
    pairs?: Pair[] | null
  }
  return readQuotes(answer.pairs ?? [])
}
