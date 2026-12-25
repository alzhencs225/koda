// Reads a swap transaction before your wallet sees it, and refuses anything
// that is not a plain swap of the amount you asked for, with the result going to
// your own account. The service that wrote the transaction is not trusted.

import { toBase58 } from './addresses'

const SYSTEM = '11111111111111111111111111111111'
const COMPUTE_BUDGET = 'ComputeBudget111111111111111111111111111111'
const TOKEN_ACCOUNTS = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
const TOKENS = new Set([
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
])
const JUPITER = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'

/** The most a trade may pay in network tips, in lamports (0.003 SOL). */
const MAX_TIP = 3_000_000n
const DEFAULT_UNITS = 1_400_000n

/**
 * The two kinds of swap that koda accepts, by the first 8 bytes of their data,
 * with the places of the accounts that matter.
 */
const SWAPS: Record<string, { owner: number; from: number; to: number }> = {
  e517cb977ae3ad2a: { owner: 1, from: 2, to: 3 },
  c1209b3341d69c81: { owner: 2, from: 3, to: 6 },
}
/** Only the first kind can name a second account to pay out to. */
const OTHER_PAYOUT = 4

export interface ExpectedSwap {
  wallet: string
  /** Your own accounts, worked out by koda and not by the service. */
  fromAccount: string
  toAccount: string
  /** Where your wallet keeps SOL during a swap. */
  solAccount: string
  /** What goes in, in the smallest unit of the coin or of SOL. */
  amountIn: bigint
  /** What the quote promised, in the smallest unit. */
  amountOut: bigint
  /** In 1/100 %. */
  slippageBps: number
}

class Reader {
  private at = 0
  private readonly bytes: Uint8Array
  constructor(bytes: Uint8Array) {
    this.bytes = bytes
  }
  take(count: number): Uint8Array {
    if (this.at + count > this.bytes.length) throw new Error('it is cut off')
    this.at += count
    return this.bytes.slice(this.at - count, this.at)
  }
  byte(): number {
    return this.take(1)[0]
  }
  /** Solana's short way to write small numbers. */
  count(): number {
    let value = 0
    for (let shift = 0; shift < 21; shift += 7) {
      const byte = this.byte()
      value |= (byte & 127) << shift
      if (byte < 128) return value
    }
    throw new Error('it is damaged')
  }
  list<T>(read: () => T): T[] {
    return Array.from({ length: this.count() }, read)
  }
}

function readNumber(bytes: Uint8Array, start: number, length: number): bigint {
  if (start < 0 || start + length > bytes.length) throw new Error('it is damaged')
  let value = 0n
  for (let i = length - 1; i >= 0; i -= 1) {
    value = value * 256n + BigInt(bytes[start + i])
  }
  return value
}

/** Throws with a plain reason when the transaction is not what you asked. */
export function checkSwap(transaction: Uint8Array, expected: ExpectedSwap) {
  const reader = new Reader(transaction)
  const signatures = reader.count()
  reader.take(signatures * 64)

  let signers = reader.byte()
  if (signers >= 128) {
    if (signers !== 128) throw new Error('it has an unknown version')
    signers = reader.byte()
  }
  reader.take(2)
  const keys = reader.list(() => toBase58(reader.take(32)))
  reader.take(32)
  const steps = reader.list(() => ({
    program: keys[reader.byte()],
    accounts: reader.list(() => reader.byte()),
    data: reader.take(reader.count()),
  }))

  if (signatures !== 1 || signers !== 1 || keys[0] !== expected.wallet) {
    throw new Error('it is not for your wallet alone')
  }

  /** Accounts from a lookup table have no address here, and never match. */
  const at = (accounts: number[], place: number): string | undefined =>
    keys[accounts[place]]
  const mine = [expected.fromAccount, expected.toAccount, expected.solAccount]
  const paysWithSol = expected.fromAccount === expected.solAccount

  let swaps = 0
  let solMoved = 0n
  let units = DEFAULT_UNITS
  let unitPrice = 0n
  for (const { program, accounts, data } of steps) {
    if (program === COMPUTE_BUDGET) {
      if (data[0] === 2) units = readNumber(data, 1, 4)
      if (data[0] === 3) unitPrice = readNumber(data, 1, 8)
    } else if (program === SYSTEM) {
      // Only one thing is allowed: setting your own SOL aside for the swap.
      if (
        readNumber(data, 0, 4) !== 2n ||
        at(accounts, 1) !== expected.solAccount
      ) {
        throw new Error('it sends sol somewhere else')
      }
      solMoved += readNumber(data, 4, 8)
    } else if (TOKENS.has(program)) {
      // 17 counts the SOL that was set aside. 9 gives it back to you.
      const isMine = at(accounts, 0) === expected.solAccount
      const counts = data[0] === 17 && data.length === 1
      const givesBack =
        data[0] === 9 && data.length === 1 && accounts[1] === 0
      if (!isMine || !(counts || givesBack)) {
        throw new Error('it does more than swap')
      }
    } else if (program === TOKEN_ACCOUNTS) {
      // 0 and 1 open an account. It has to be one of yours.
      const opens = data.length === 0 || (data.length === 1 && data[0] < 2)
      const account = at(accounts, 1)
      if (!opens || accounts[2] !== 0 || !account || !mine.includes(account)) {
        throw new Error('it opens an account that is not yours')
      }
    } else if (program === JUPITER) {
      swaps += 1
      checkRoute(accounts, data)
    } else {
      throw new Error('it uses a program koda does not know')
    }
  }

  if (swaps !== 1) throw new Error('it is not one swap')
  if (solMoved > (paysWithSol ? expected.amountIn : 0n)) {
    throw new Error('it moves more sol than you asked')
  }
  if ((units * unitPrice) / 1_000_000n > MAX_TIP) {
    throw new Error('the network tip is too high')
  }

  function checkRoute(accounts: number[], data: Uint8Array) {
    const kind = [...data.slice(0, 8)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
    if (!Object.hasOwn(SWAPS, kind)) {
      throw new Error('it is a kind of swap koda does not know')
    }
    const { owner, from, to } = SWAPS[kind]
    if (accounts[owner] !== 0 || at(accounts, from) !== expected.fromAccount) {
      throw new Error('it does not pay from your account')
    }
    const other = to < OTHER_PAYOUT ? at(accounts, OTHER_PAYOUT) : JUPITER
    if (
      at(accounts, to) !== expected.toAccount ||
      (other !== JUPITER && other !== expected.toAccount)
    ) {
      throw new Error('the coins would go to someone else')
    }

    // The data ends with: amount in, amount out, slippage and the app's fee.
    const end = data.length
    if (readNumber(data, end - 19, 8) !== expected.amountIn) {
      throw new Error('the amount is different')
    }
    if (
      readNumber(data, end - 11, 8) < expected.amountOut ||
      readNumber(data, end - 3, 2) > BigInt(expected.slippageBps)
    ) {
      throw new Error('you would get less than the price you saw')
    }
    if (data[end - 1] !== 0) throw new Error('someone added a fee')
  }
}
