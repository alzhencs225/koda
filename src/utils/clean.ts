// Outside services and files are not trusted. Everything they say goes through
// here before koda shows it, saves it or does math with it.

/** Plain text on one line, without invisible or direction-changing letters. */
export function cleanText(value: unknown, longest: number): string {
  if (typeof value !== 'string') return ''
  const plain = value
    // Anyone can name a coin, and these can make one name look like another.
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return [...plain].slice(0, longest).join('').trim()
}

/** A number of zero or more, also when it came as text. Null for the rest. */
export function cleanAmount(value: unknown): number | null {
  const number = cleanNumber(value)
  return number === null || number < 0 ? null : number
}

/** Nothing real is this big. Math with more can end in "not a number". */
export const MAX_NUMBER = 1e21

/** Any normal number, also when it came as text. Null for the rest. */
export function cleanNumber(value: unknown): number | null {
  if (typeof value === 'string' && value.trim() !== '') value = Number(value)
  return typeof value === 'number' && Math.abs(value) <= MAX_NUMBER ? value : null
}

/** A moment in time that every browser can read, or null. */
export const cleanDate = (value: unknown): string | null =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null
