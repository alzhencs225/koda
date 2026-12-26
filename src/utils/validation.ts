import type { Follow } from '../types/koda'

// Base58 leaves out 0, O, I and l because they are easy to mix up.
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export const isSolanaAddress = (text: string) => SOLANA_ADDRESS.test(text)

/**
 * Checks the format of an already trimmed address. Returns an error message,
 * or null when it is fine. This does not prove that the wallet exists.
 */
export function checkWalletAddress(
  address: string,
  follows: Follow[],
): string | null {
  if (address === '') return 'paste a wallet address first.'
  if (!SOLANA_ADDRESS.test(address)) {
    return 'that is not a solana address. it should be 32 to 44 letters and numbers.'
  }
  if (follows.some((follow) => follow.id === address)) {
    return 'you already copy this wallet.'
  }
  return null
}

/** Reads a number typed by a person. Returns null when it is not valid. */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[$%\s]/g, '')
  // Many countries write 1.5 as "1,5". Leaving out that comma would make it 15,
  // so a comma only counts where it splits thousands.
  if (!/^(\d+|[1-9]\d{0,2}(,\d{3})+)(\.\d+)?$/.test(cleaned)) return null
  const value = Number(cleaned.replaceAll(',', ''))
  return Number.isFinite(value) ? value : null
}

const MAX_URL = 500

/** Empty is fine, because the public connection is the default. */
export function checkRpcUrl(url: string): string | null {
  if (url === '') return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return 'enter a full address that starts with https://'
  }
  if (parsed.protocol !== 'https:') {
    return 'enter a full address that starts with https://'
  }
  // Browsers refuse to ask such an address, so nothing would work.
  if (parsed.username || parsed.password) {
    return 'the address cannot have a username or password in front of the @.'
  }
  if (parsed.hash) return 'the address cannot have a # in it.'
  if (url.length > MAX_URL || /\s/.test(url)) {
    return 'that address is too long or has a space in it.'
  }
  return null
}

const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/

/** The name of one Solana transaction, as used in links to an explorer. */
export const isSignature = (text: unknown): text is string =>
  typeof text === 'string' && SIGNATURE.test(text)
