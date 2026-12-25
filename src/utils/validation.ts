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
  const cleaned = input.replace(/[$,%\s]/g, '')
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

/** Empty is fine, because the public connection is the default. */
export function checkRpcUrl(url: string): string | null {
  if (url === '') return null
  try {
    if (new URL(url).protocol === 'https:') return null
  } catch {
    // Not a URL at all. Same message as below.
  }
  return 'enter a full address that starts with https://'
}
