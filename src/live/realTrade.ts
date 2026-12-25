import { checkSwap } from './checkSwap'
import { SOL_MINT } from './readTrades'
import type { SolanaTransaction } from './readTrades'
import { fetchQuotes, getJson } from './services'

// Prepares real trades through Jupiter. This file never signs or sends: only
// your own wallet can do that, after you approve it there. koda takes no fee.

const SWAP_API = 'https://api.jup.ag/swap/v1'
export const LAMPORTS = 1e9
/** The most the price may slip before a trade is called off, in 1/100 %. */
const BUY_SLIPPAGE_BPS = 200
const SELL_SLIPPAGE_BPS = 500
/** A trade that moves the price more than this is refused, in percent. */
export const MAX_IMPACT_PCT = 5
/** The most to pay so the trade is handled quickly, in lamports. */
const MAX_TIP_LAMPORTS = 1_000_000

interface JupiterQuote {
  outAmount?: string
  otherAmountThreshold?: string
  priceImpactPct?: string
  platformFee?: unknown
  routePlan?: { swapInfo?: { label?: string } }[]
}

export interface SwapQuote {
  /** In the smallest unit of each side, as Jupiter wants them. */
  amountIn: string
  amountOut: string
  amountOutMin: string
  /** How far your own trade moves the price, in percent. */
  impactPct: number
  /** The exchanges the trade goes through. */
  route: string[]
  /** The untouched answer, which Jupiter needs back for the next step. */
  answer: JupiterQuote
}

const isCount = (text: string | undefined): text is string =>
  text !== undefined && /^[1-9]\d*$/.test(text)

export function readQuote(answer: JupiterQuote, amountIn: string): SwapQuote {
  const { outAmount, otherAmountThreshold } = answer
  if (!isCount(outAmount) || !isCount(otherAmountThreshold)) {
    throw new Error('nobody trades this coin right now')
  }
  if (answer.platformFee) throw new Error('someone added a fee to this trade')
  return {
    amountIn,
    amountOut: outAmount,
    amountOutMin: otherAmountThreshold,
    // Jupiter gives a fraction, so 0.01 is 1%.
    impactPct: Math.abs(Number(answer.priceImpactPct) || 0) * 100,
    route: [
      ...new Set(
        (answer.routePlan ?? []).flatMap(
          (step) => step.swapInfo?.label?.toLowerCase() ?? [],
        ),
      ),
    ],
    answer,
  }
}

async function fetchQuote(
  inputMint: string,
  outputMint: string,
  amount: string,
  slippageBps: number,
): Promise<SwapQuote> {
  const query = new URLSearchParams({
    inputMint,
    outputMint,
    amount,
    slippageBps: String(slippageBps),
  })
  const answer = await getJson(`${SWAP_API}/quote?${query}`)
  return readQuote(answer as JupiterQuote, amount)
}

export async function fetchSolPrice(): Promise<number> {
  const price = (await fetchQuotes([SOL_MINT]))[SOL_MINT]?.priceUsd
  if (!price) throw new Error('no price for sol right now')
  return price
}

/** What buying for this many dollars would give right now. */
export async function quoteBuy(mint: string, usd: number): Promise<SwapQuote> {
  const lamports = Math.round((usd / (await fetchSolPrice())) * LAMPORTS)
  return fetchQuote(SOL_MINT, mint, String(lamports), BUY_SLIPPAGE_BPS)
}

/** What selling this much of a coin would give right now, in lamports. */
export function quoteSell(mint: string, amount: string): Promise<SwapQuote> {
  return fetchQuote(mint, SOL_MINT, amount, SELL_SLIPPAGE_BPS)
}

/** Asks for the transaction of a quote, and checks it before you see it. */
export async function buildSwap(
  quote: SwapQuote,
  wallet: string,
  side: 'buy' | 'sell',
): Promise<Uint8Array> {
  if (side === 'buy' && quote.impactPct > MAX_IMPACT_PCT) {
    throw new Error(
      `this trade alone would move the price ${quote.impactPct.toFixed(1)}%`,
    )
  }
  const answer = (await getJson(`${SWAP_API}/swap`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote.answer,
      userPublicKey: wallet,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: {
        priorityLevelWithMaxLamports: {
          maxLamports: MAX_TIP_LAMPORTS,
          priorityLevel: 'high',
        },
      },
    }),
  })) as { swapTransaction?: string; simulationError?: unknown }
  if (!answer.swapTransaction) throw new Error('jupiter gave no transaction')
  if (answer.simulationError) {
    throw new Error('a test run of this trade failed, so it was not sent')
  }

  const transaction = Uint8Array.from(atob(answer.swapTransaction), (letter) =>
    letter.charCodeAt(0),
  )
  try {
    checkSwap(transaction, {
      wallet,
      amountIn: BigInt(quote.amountIn),
      paysWithSol: side === 'buy',
    })
  } catch (error) {
    throw new Error(
      `koda refused this transaction: ${(error as Error).message}`,
      { cause: error },
    )
  }
  return transaction
}

export interface Fill {
  /** How much of the coin came in (or went out), in its smallest unit. */
  coins: string
  /** How your SOL changed, fees included. Negative for a buy. */
  lamports: number
}

/** What a finished trade really did to your wallet. Null when it failed. */
export function readFill(
  { meta, transaction }: SolanaTransaction,
  wallet: string,
  mint: string,
): Fill | null {
  if (!meta || meta.err) return null
  const index = transaction.message.accountKeys.findIndex(
    (key) => key.pubkey === wallet,
  )
  if (index === -1) return null
  const held = (balances: typeof meta.preTokenBalances) =>
    (balances ?? [])
      .filter((item) => item.owner === wallet && item.mint === mint)
      .reduce((sum, item) => sum + BigInt(item.uiTokenAmount.amount ?? 0), 0n)
  const change = held(meta.postTokenBalances) - held(meta.preTokenBalances)
  return {
    coins: String(change < 0n ? -change : change),
    lamports: meta.postBalances[index] - meta.preBalances[index],
  }
}
