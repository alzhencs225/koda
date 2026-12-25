// Reads a swap transaction before your wallet sees it, and refuses anything
// that is not a plain swap of the amount you asked for.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

/** Turns bytes into the text Solana uses for addresses and signatures. */
export function toBase58(bytes: Uint8Array): string {
  let value = 0n
  for (const byte of bytes) value = value * 256n + BigInt(byte)
  let text = ''
  while (value > 0n) {
    text = ALPHABET[Number(value % 58n)] + text
    value /= 58n
  }
  let zeros = 0
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1
  return '1'.repeat(zeros) + text
}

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

export interface ExpectedSwap {
  wallet: string
  /** What goes in, in the smallest unit of the coin or of SOL. */
  amountIn: bigint
  paysWithSol: boolean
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

function toNumber(bytes: Uint8Array, start: number, length: number): bigint {
  if (start + length > bytes.length) throw new Error('it is damaged')
  let value = 0n
  for (let i = length - 1; i >= 0; i -= 1) {
    value = value * 256n + BigInt(bytes[start + i])
  }
  return value
}

function contains(data: Uint8Array, amount: bigint): boolean {
  for (let start = 8; start + 8 <= data.length; start += 1) {
    if (toNumber(data, start, 8) === amount) return true
  }
  return false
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

  let swaps = 0
  let solMoved = 0n
  let units = DEFAULT_UNITS
  let unitPrice = 0n
  for (const { program, accounts, data } of steps) {
    if (program === COMPUTE_BUDGET) {
      if (data[0] === 2) units = toNumber(data, 1, 4)
      if (data[0] === 3) unitPrice = toNumber(data, 1, 8)
    } else if (program === SYSTEM) {
      if (toNumber(data, 0, 4) !== 2n) throw new Error('it does more than swap')
      solMoved += toNumber(data, 4, 8)
    } else if (TOKENS.has(program)) {
      // 1, 16 and 18 open an account, 17 updates one, 9 closes one.
      const allowed = [1, 9, 16, 17, 18].includes(data[0])
      // What is left in a closed account has to come back to you.
      const comesBack = data[0] !== 9 || accounts[1] === 0
      if (!allowed || !comesBack) throw new Error('it does more than swap')
    } else if (program === JUPITER) {
      swaps += 1
      if (!contains(data, expected.amountIn)) {
        throw new Error('the amount is different')
      }
    } else if (program !== TOKEN_ACCOUNTS) {
      throw new Error('it uses a program koda does not know')
    }
  }

  if (swaps !== 1) throw new Error('it is not one swap')
  if (solMoved > (expected.paysWithSol ? expected.amountIn : 0n)) {
    throw new Error('it moves more sol than you asked')
  }
  if ((units * unitPrice) / 1_000_000n > MAX_TIP) {
    throw new Error('the network tip is too high')
  }
}
