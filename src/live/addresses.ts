// Solana addresses: reading and writing them, and working out which token
// account belongs to a wallet, without having to trust anyone's answer.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const TOKEN_ACCOUNTS = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'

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

/** The 32 bytes of an address. Throws when it is not one. */
export function addressBytes(address: string): Uint8Array {
  let value = 0n
  for (const letter of address) {
    const digit = ALPHABET.indexOf(letter)
    if (digit === -1) throw new Error('that is not a solana address')
    value = value * 58n + BigInt(digit)
  }
  const bytes = new Uint8Array(32)
  for (let i = 31; i >= 0; i -= 1) {
    bytes[i] = Number(value & 255n)
    value >>= 8n
  }
  if (value > 0n || toBase58(bytes) !== address) {
    throw new Error('that is not a solana address')
  }
  return bytes
}

const P = 2n ** 255n - 19n
const D =
  37095705934669439343138083508754565189542113879843219016388785533085940283555n

const mod = (value: bigint) => ((value % P) + P) % P

function power(base: bigint, exponent: bigint): bigint {
  let result = 1n
  let factor = mod(base)
  for (let left = exponent; left > 0n; left >>= 1n) {
    if (left & 1n) result = (result * factor) % P
    factor = (factor * factor) % P
  }
  return result
}

/** Addresses on the curve can have a private key. Program accounts cannot. */
export function isOnCurve(bytes: Uint8Array): boolean {
  let y = 0n
  for (let i = 31; i >= 0; i -= 1) {
    y = y * 256n + BigInt(i === 31 ? bytes[i] & 127 : bytes[i])
  }
  const squared = mod(y * y)
  const top = mod(squared - 1n)
  const bottom = mod(D * squared + 1n)
  return top === 0n || power(top * bottom, (P - 1n) / 2n) === 1n
}

/** The one standard account where a wallet keeps a coin. */
export async function tokenAccountOf(
  wallet: string,
  mint: string,
  tokenProgram: string,
): Promise<string> {
  const seeds = [wallet, tokenProgram, mint].flatMap((address) => [
    ...addressBytes(address),
  ])
  const ending = [
    ...addressBytes(TOKEN_ACCOUNTS),
    ...new TextEncoder().encode('ProgramDerivedAddress'),
  ]
  for (let bump = 255; bump >= 0; bump -= 1) {
    const hash = new Uint8Array(
      await crypto.subtle.digest(
        'SHA-256',
        new Uint8Array([...seeds, bump, ...ending]),
      ),
    )
    if (!isOnCurve(hash)) return toBase58(hash)
  }
  throw new Error('no account for this coin')
}
