import { DEAD_LIQUIDITY_USD } from '../engine/account'
import type { Coin } from '../types/koda'
import { cleanAmount, cleanText } from '../utils/clean'
import { isSolanaAddress } from '../utils/validation'
import type { SolanaTransaction } from './readTrades'

// The two outside services that live mode talks to.

/** A free public Solana connection that browsers may use. */
export const PUBLIC_RPC_URL = 'https://solana-rpc.publicnode.com'
/** Solana's own free connection. It does not take websites, only programs. */
export const SOLANA_RPC_URL = 'https://api.mainnet-beta.solana.com'

const PRICE_URL = 'https://api.dexscreener.com/tokens/v1/solana'
export const POOLS_URL = 'https://api.dexscreener.com/token-pairs/v1/solana'
const SEARCH_URL = 'https://api.dexscreener.com/latest/dex/search'
const MAX_COINS_PER_REQUEST = 30
const TIMEOUT_MS = 12_000
export const TOO_BUSY = 'too many requests'
/** The longest reason from a service that koda repeats, in letters. */
const MAX_REASON = 120

export async function getJson(
  url: string,
  options?: RequestInit,
): Promise<unknown> {
  const response = await fetch(url, {
    ...options,
    // Never send cookies, and never say which page asked.
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    // These services answer directly. A detour could lead anywhere.
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status === 429) throw new Error(TOO_BUSY)
  if (!response.ok) throw new Error(`the service answered ${response.status}`)
  return JSON.parse(await readText(response))
}

/** Far more than any real answer. Without a limit, one could fill the memory. */
const MAX_ANSWER_BYTES = 10_000_000

/** The text of an answer. Stops reading when it goes on and on. */
export async function readText(
  response: Response,
  most = MAX_ANSWER_BYTES,
): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.length
    if (size > most) {
      await reader.cancel().catch(() => {})
      throw new Error('the answer was far too long')
    }
    text += decoder.decode(value, { stream: true })
  }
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
  })) as { result?: T; error?: { message?: unknown } | null } | null
  if (answer?.error || answer?.result === undefined) {
    // The service wrote this text, and koda may show it to you.
    const reason = cleanText(answer?.error?.message, MAX_REASON)
    throw new Error(reason || 'the answer was empty')
  }
  return answer.result
}

/** The first block of the real Solana. Test networks have another one. */
const MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'

/** Why a Solana connection cannot be used, or null when it works. */
export async function checkConnection(rpcUrl: string): Promise<string | null> {
  try {
    const genesis = await rpc<unknown>(rpcUrl, 'getGenesisHash', [])
    return genesis === MAINNET_GENESIS
      ? null
      : 'that address answers, but it is not the real solana network.'
  } catch {
    return 'that address did not answer koda, so nothing was changed.'
  }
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

export async function fetchLamports(
  rpcUrl: string,
  wallet: string,
): Promise<number> {
  const answer = await rpc<{ value: number }>(rpcUrl, 'getBalance', [
    wallet,
    { commitment: 'confirmed' },
  ])
  // Anything else would slip past the check that you have enough.
  if (!Number.isSafeInteger(answer?.value) || answer.value < 0) {
    throw new Error('the balance was unclear')
  }
  return answer.value
}

/** How much of a coin is in one coin account, in its smallest unit. */
export async function fetchHeld(
  rpcUrl: string,
  account: string,
): Promise<bigint> {
  const { value } = await rpc<{
    value: {
      data?: { parsed?: { info?: { tokenAmount?: { amount?: string } } } }
    } | null
  }>(rpcUrl, 'getAccountInfo', [
    account,
    { encoding: 'jsonParsed', commitment: 'confirmed' },
  ])
  // An empty coin account is often closed, to get its deposit back.
  if (value === null) return 0n
  const amount = value.data?.parsed?.info?.tokenAmount?.amount
  if (!amount || !/^\d+$/.test(amount)) throw new Error('the balance was unclear')
  return BigInt(amount)
}

/** Null while Solana does not know the transaction. */
export async function fetchStatus(
  rpcUrl: string,
  signature: string,
): Promise<{ err: unknown; confirmationStatus?: string | null } | null> {
  const answer = await rpc<{
    value: ({ err: unknown; confirmationStatus?: string | null } | null)[]
  }>(rpcUrl, 'getSignatureStatuses', [
    [signature],
    { searchTransactionHistory: true },
  ])
  return answer.value[0]
}

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const NEW_TOKEN_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

export interface MintFacts {
  decimals: number
  /** The program that keeps track of this coin. */
  tokenProgram: string
  /** Someone can still create more coins. */
  canMint: boolean
  /** Someone can still stop wallets from selling. */
  canFreeze: boolean
  /** Other powers of the maker that can cost you your coins. */
  traps: string[]
}

export interface MintAnswer {
  owner?: string
  data?: {
    parsed?: {
      type?: string
      info?: {
        decimals?: number
        mintAuthority?: string | null
        freezeAuthority?: string | null
        extensions?: {
          extension?: string
          state?: {
            delegate?: string | null
            programId?: string | null
            accountState?: string
            newerTransferFee?: { transferFeeBasisPoints?: number }
          }
        }[]
      }
    }
  }
}

/** Null when it is not a coin. */
export function readMint(answer: MintAnswer | null): MintFacts | null {
  const { type, info } = answer?.data?.parsed ?? {}
  const tokenProgram = answer?.owner
  if (tokenProgram !== TOKEN_PROGRAM && tokenProgram !== NEW_TOKEN_PROGRAM) {
    return null
  }
  if (type !== 'mint' || info?.decimals === undefined) return null
  // Solana keeps this in one byte. Prices are worked out with it.
  const { decimals } = info
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) return null
  const traps = (info.extensions ?? []).flatMap(({ extension, state }) => {
    if (extension === 'permanentDelegate' && state?.delegate) {
      return 'the maker can take your coins'
    }
    if (extension === 'transferHook' && state?.programId) {
      return 'the maker can block your sale'
    }
    if (extension === 'pausableConfig') {
      return 'the maker can pause all trades'
    }
    if (extension === 'nonTransferable') return 'it can never be sold'
    if (
      extension === 'defaultAccountState' &&
      state?.accountState === 'frozen'
    ) {
      return 'new owners start frozen'
    }
    if (
      extension === 'transferFeeConfig' &&
      (state?.newerTransferFee?.transferFeeBasisPoints ?? 0) > 0
    ) {
      return 'the maker takes a cut of every trade'
    }
    return []
  })
  return {
    decimals,
    tokenProgram,
    canMint: Boolean(info.mintAuthority),
    canFreeze: Boolean(info.freezeAuthority),
    traps,
  }
}

/** What the maker of a coin can still do, in plain words. */
export function makerDangers({ canMint, canFreeze, traps }: MintFacts) {
  return [
    ...(canFreeze ? ['the maker can stop you from selling'] : []),
    ...(canMint ? ['the maker can still create more coins'] : []),
    ...traps,
  ]
}

/** Null when the address is not a coin. */
export async function fetchMint(
  rpcUrl: string,
  mint: string,
): Promise<MintFacts | null> {
  const { value } = await rpc<{ value: MintAnswer | null }>(
    rpcUrl,
    'getAccountInfo',
    [mint, { encoding: 'jsonParsed' }],
  )
  return readMint(value)
}

export type CoinQuote = Omit<Coin, 'trail'>

/** The short name of a coin. Its maker chose it, so it can say anything. */
export const symbolOf = (value: unknown) =>
  cleanText(value, 16).toLowerCase() || 'unnamed'

/** What DexScreener should say. Nothing in it is trusted. */
interface Pair {
  chainId?: unknown
  baseToken?: { address?: unknown; symbol?: unknown } | null
  priceUsd?: unknown
  liquidity?: { usd?: unknown } | null
  marketCap?: unknown
  fdv?: unknown
}

/** Picks the deepest market for each coin. */
export function readQuotes(pairs: Pair[]): Record<string, CoinQuote> {
  const quotes: Record<string, CoinQuote> = {}
  for (const pair of pairs) {
    if (pair?.chainId && pair.chainId !== 'solana') continue
    const mint = pair?.baseToken?.address
    const priceUsd = cleanAmount(pair?.priceUsd)
    if (typeof mint !== 'string' || !isSolanaAddress(mint) || !priceUsd) continue

    const liquidityUsd = cleanAmount(pair.liquidity?.usd)
    const best = quotes[mint]
    if (best && (best.liquidityUsd ?? 0) >= (liquidityUsd ?? 0)) continue
    quotes[mint] = {
      symbol: symbolOf(pair.baseToken?.symbol),
      priceUsd,
      liquidityUsd,
      marketCapUsd: cleanAmount(pair.marketCap) ?? cleanAmount(pair.fdv),
    }
  }
  return quotes
}

/**
 * Coins without a known price are left out of the answer. With "strict" it
 * fails instead when a price could not be checked, for real money.
 */
export async function fetchQuotes(
  mints: string[],
  strict = false,
): Promise<Record<string, CoinQuote>> {
  const quotes: Record<string, CoinQuote> = {}
  for (let i = 0; i < mints.length; i += MAX_COINS_PER_REQUEST) {
    const group = mints.slice(i, i + MAX_COINS_PER_REQUEST)
    const pairs = await getJson(`${PRICE_URL}/${group.join(',')}`)
    if (Array.isArray(pairs)) Object.assign(quotes, readQuotes(pairs))
  }

  // The group answer has one pool per coin, and it can be an abandoned launch
  // pool with a wrong price. Those have next to no liquidity, so check all of
  // the pools before anything is sold for that price.
  const unsure = Object.keys(quotes).filter(
    (mint) => (quotes[mint].liquidityUsd ?? 0) < DEAD_LIQUIDITY_USD,
  )
  await Promise.all(
    unsure.map(async (mint) => {
      try {
        const pairs = await getJson(`${POOLS_URL}/${mint}`)
        if (!Array.isArray(pairs)) return
        quotes[mint] = readQuotes(pairs)[mint] ?? quotes[mint]
      } catch (error) {
        if (strict) throw error
        // No price is better than a wrong one. The other coins still have
        // theirs, so one dead coin never stops the targets of the rest.
        delete quotes[mint]
      }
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
  return readQuotes(Array.isArray(answer?.pairs) ? answer.pairs : [])
}
