import { checkRealBuy, NOT_ASKED, NOT_HELD, realHoldings } from '../engine/realPlan'
import type { RealTrade } from '../engine/realPlan'
import { changeTrade, getBook, refreshBook, updateBook } from '../state/realBook'
import { getState } from '../state/store'
import { tokenAccountOf } from './addresses'
import { buildSwap, LAMPORTS, quoteBuy, quoteSell, readFill } from './realTrade'
import {
  fetchHeld,
  fetchLamports,
  fetchMint,
  fetchStatus,
  fetchTransaction,
} from './services'
import { addressOf, askWallet, Declined, getConnection } from './wallet'

// Makes one real trade: check, prepare, ask your wallet, then read what
// really happened from Solana.

/** SOL that stays in your wallet for network fees and account deposits. */
export const KEEP_LAMPORTS = 0.01 * LAMPORTS
const CHECK_MS = 3_000
const CHECKS = 25
const QUICK_CHECKS = 3
/** After this long without an answer, a trade counts as unsure. */
export const LOST_MS = 3 * 60_000
/** A signed trade is only valid for about a minute. */
const EXPIRED_MS = 5 * 60_000
/** Every connection still knows trades this young, so "never seen" is true. */
const REMEMBERED_MS = 60 * 60_000
const LOCK = 'koda-real'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const messageOf = (error: unknown) =>
  error instanceof Error ? error.message.toLowerCase() : 'something went wrong'

export interface RealBuy {
  mint: string
  symbol: string
  usd: number
  /** The planned trade in the live account that this makes real. */
  positionId?: string
}

type Draft = Pick<
  RealTrade,
  'side' | 'mint' | 'symbol' | 'usd' | 'positionId' | 'buyId'
>

/** One real trade at a time, also when koda is open in several tabs. */
function alone<T>(work: () => Promise<T>): Promise<T> {
  if (!('locks' in navigator)) {
    return Promise.reject(new Error('this browser is too old for real trades'))
  }
  return navigator.locks.request(LOCK, { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('another real trade is still busy')
    return work()
  }) as Promise<T>
}

async function run(
  draft: Draft,
  prepare: (wallet: string) => Promise<Uint8Array>,
): Promise<void> {
  const wallet = addressOf(getConnection())
  if (!wallet) throw new Error('connect your wallet first')
  const trade: RealTrade = {
    ...draft,
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    wallet,
    status: 'failed',
    note: NOT_ASKED,
  }
  // Written down first, so a closed page can never lead to a second try.
  await updateBook((book) => ({ ...book, trades: [trade, ...book.trades] }))

  let transaction: Uint8Array
  try {
    transaction = await prepare(wallet)
  } catch (error) {
    await changeTrade(trade.id, { note: messageOf(error) })
    throw error
  }

  await changeTrade(trade.id, { status: 'asking', note: undefined })
  let signature: string
  try {
    signature = await askWallet(transaction, wallet)
  } catch (error) {
    if (error instanceof Declined) {
      await changeTrade(trade.id, { status: 'declined', note: messageOf(error) })
    } else {
      await changeTrade(trade.id, {
        status: 'unsure',
        note: 'your wallet gave an error. look in your wallet to see if it went through',
      })
    }
    throw error
  }
  // It is on its way now, so keep following it even if saving fails.
  await changeTrade(trade.id, { status: 'sent', signature }).catch(() => {})
  await finish({ ...trade, signature })
}

/** Waits for Solana, then writes down what really moved. */
async function finish(trade: RealTrade, checks = CHECKS): Promise<void> {
  const { rpcUrl } = getState()
  const { id, signature, wallet, mint } = trade
  if (!signature) return
  let neverSeen = false
  for (let i = 0; i < checks; i += 1) {
    if (i > 0) await wait(CHECK_MS)
    try {
      const status = await fetchStatus(rpcUrl, signature)
      neverSeen = status === null
      if (status?.err) {
        await changeTrade(id, {
          status: 'failed',
          note: 'solana refused it. you only paid the network fee',
        })
        return
      }
      if (status && status.confirmationStatus !== 'processed') {
        const transaction = await fetchTransaction(rpcUrl, signature)
        const fill = transaction && readFill(transaction, wallet, mint)
        if (fill) {
          await changeTrade(id, { status: 'done', note: undefined, ...fill })
          return
        }
      }
    } catch {
      // The connection is busy. Look again in a moment.
      neverSeen = false
    }
  }
  // Without this, a sale that got lost would keep you from selling again.
  const age = Date.now() - new Date(trade.at).getTime()
  if (neverSeen && age > EXPIRED_MS && age < REMEMBERED_MS) {
    await changeTrade(id, {
      status: 'failed',
      note: 'it never reached solana, so nothing was spent',
    })
    return
  }
  await changeTrade(id, {
    status: 'unsure',
    note: 'solana did not confirm it in time. check again before you repeat it',
  })
}

export function buyReal({ mint, symbol, usd, positionId }: RealBuy) {
  return alone(async () => {
    const book = await refreshBook()
    const problem = checkRealBuy(book, usd, new Date().toISOString())
    if (problem) throw new Error(problem)
    // Another koda tab may have been faster.
    if (positionId && book.trades.some((item) => item.positionId === positionId)) {
      throw new Error('this trade was already made')
    }
    await run({ side: 'buy', mint, symbol, usd, positionId }, async (wallet) => {
      const { rpcUrl } = getState()
      const [facts, quote, lamports] = await Promise.all([
        fetchMint(rpcUrl, mint),
        quoteBuy(mint, usd),
        fetchLamports(rpcUrl, wallet),
      ])
      if (!facts) throw new Error('this coin could not be checked')
      if (facts.canFreeze) {
        throw new Error('the maker of this coin can stop you from selling')
      }
      if (facts.traps.length > 0) {
        throw new Error(`koda does not buy this coin: ${facts.traps[0]}`)
      }
      if (Number(quote.amountIn) + KEEP_LAMPORTS > lamports) {
        throw new Error('not enough sol in your wallet, with 0.01 kept for fees')
      }
      return buildSwap(quote, wallet, 'buy', mint, facts)
    })
  })
}

export function sellReal(buy: RealTrade) {
  return alone(async () => {
    const held = realHoldings(await refreshBook()).find((item) => item.id === buy.id)
    if (!held?.coins || held.coins === '0') {
      throw new Error('this one is already sold')
    }
    if (addressOf(getConnection()) !== held.wallet) {
      throw new Error('connect the wallet that bought it')
    }
    const { mint, symbol, coins } = held
    await run(
      { side: 'sell', mint, symbol, usd: 0, buyId: held.id },
      async (wallet) => {
        const { rpcUrl } = getState()
        const facts = await fetchMint(rpcUrl, mint)
        if (!facts) throw new Error('this coin could not be checked')
        // You may have sold a part of it somewhere else.
        const account = await tokenAccountOf(wallet, mint, facts.tokenProgram)
        const inWallet = await fetchHeld(rpcUrl, account)
        if (inWallet === 0n) {
          throw new Error(NOT_HELD)
        }
        const amount = inWallet < BigInt(coins) ? String(inWallet) : coins
        const quote = await quoteSell(mint, amount)
        return buildSwap(quote, wallet, 'sell', mint, facts)
      },
    )
  })
}

/** Looks up trades that were cut off, for example by closing the page. */
export async function recheck(id?: string): Promise<void> {
  const isOpen = (trade: RealTrade) =>
    ['asking', 'sent', 'unsure'].includes(trade.status)
  // Leaves the way free for a new trade when there is nothing to look up.
  if (!getBook().trades.some(isOpen)) return
  return alone(async () => {
    const now = Date.now()
    for (const trade of (await refreshBook()).trades) {
      const age = now - new Date(trade.at).getTime()
      const old = age > LOST_MS
      const tooOld = trade.status === 'unsure' && age > REMEMBERED_MS
      if (id ? trade.id !== id : tooOld) continue
      if (!isOpen(trade)) continue
      if (trade.signature) {
        await finish(trade, trade.status === 'unsure' ? QUICK_CHECKS : CHECKS)
      }
      else if (trade.status === 'asking' && old) {
        await changeTrade(trade.id, {
          status: 'unsure',
          note: 'the page closed while your wallet was asking. look in your wallet',
        })
      }
    }
  })
}
