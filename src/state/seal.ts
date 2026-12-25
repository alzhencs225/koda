// Locks text with a password or a key: AES-256-GCM, the browser's own code.
// The website and the koda bot both use this file.

export const MIN_PASSWORD = 10
const ROUNDS = 600_000
const MAX_ROUNDS = 5_000_000

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function toText64(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

export const fromText64 = (text: string) =>
  Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0))

export const randomBytes = (count: number) =>
  crypto.getRandomValues(new Uint8Array(count))

export const importKey = (raw: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])

/**
 * The label is not secret. It ties the text to its place, so locked texts
 * cannot be swapped with each other.
 */
export async function lockText(
  key: CryptoKey,
  label: string,
  text: string,
): Promise<string> {
  // A new random start for every save. Reusing one would break the lock.
  const iv = randomBytes(12)
  const locked = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(label) },
    key,
    encoder.encode(text),
  )
  return `${toText64(iv)}.${toText64(new Uint8Array(locked))}`
}

/** Throws when the key is wrong or a single letter was changed. */
export async function unlockText(
  key: CryptoKey,
  label: string,
  locked: string,
): Promise<string> {
  const [iv, data] = locked.split('.')
  const text = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: fromText64(iv),
      additionalData: encoder.encode(label),
    },
    key,
    fromText64(data),
  )
  return decoder.decode(text)
}

async function passwordKey(password: string, salt: string, rounds: number) {
  const base = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: fromText64(salt),
      iterations: rounds,
    },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** Text that only a password can open. */
export interface Sealed {
  sealed: 1
  salt: string
  rounds: number
  data: string
}

export function isSealed(value: unknown): value is Sealed {
  if (typeof value !== 'object' || value === null) return false
  const { sealed, salt, rounds, data } = value as Record<string, unknown>
  return (
    sealed === 1 &&
    typeof salt === 'string' &&
    typeof data === 'string' &&
    // A made-up file must not keep the browser busy forever.
    typeof rounds === 'number' &&
    Number.isInteger(rounds) &&
    rounds > 0 &&
    rounds <= MAX_ROUNDS
  )
}

export async function seal(
  text: string,
  password: string,
  label: string,
): Promise<Sealed> {
  const salt = toText64(randomBytes(16))
  const key = await passwordKey(password, salt, ROUNDS)
  return { sealed: 1, salt, rounds: ROUNDS, data: await lockText(key, label, text) }
}

/** Null when the password is wrong or the text was changed. */
export async function unseal(
  { salt, rounds, data }: Sealed,
  password: string,
  label: string,
): Promise<string | null> {
  try {
    return await unlockText(
      await passwordKey(password, salt, rounds),
      label,
      data,
    )
  } catch {
    return null
  }
}

/** Why a new password is not good enough, or null. */
export function checkPassword(password: string, again: string): string | null {
  if (password.length < MIN_PASSWORD) {
    return `use at least ${MIN_PASSWORD} letters. a few random words work well.`
  }
  if (password !== again) return 'the two passwords are not the same.'
  return null
}
