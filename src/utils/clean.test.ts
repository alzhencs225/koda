import { expect, it } from 'vitest'
import { cleanAmount, cleanDate, cleanNumber, cleanText } from './clean'

it('removes letters that can disguise a name', () => {
  // Right-to-left override, zero width space, and a line break.
  expect(cleanText('us\u202Edc\u200B\nx', 16)).toBe('us dc x')
  expect(cleanText('  bonk  ', 16)).toBe('bonk')
  expect(cleanText('🧀奶酪', 2)).toBe('🧀奶')
  expect(cleanText({ toString: () => 'x' }, 16)).toBe('')
})

it('only lets normal numbers through', () => {
  expect(cleanAmount('12.5')).toBe(12.5)
  expect(cleanAmount(0)).toBe(0)
  for (const odd of [-1, NaN, Infinity, 'abc', '', null, undefined, {}, [], true]) {
    expect(cleanAmount(odd)).toBeNull()
  }
  expect(cleanNumber(-3)).toBe(-3)
})

it('only lets real dates through', () => {
  expect(cleanDate('2026-12-25T00:00:00Z')).toBe('2026-12-25T00:00:00Z')
  expect(cleanDate('soon')).toBeNull()
  expect(cleanDate(5)).toBeNull()
})
