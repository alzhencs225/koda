import { expect, it } from 'vitest'
import { formatCompactUsd, formatPrice, formatSignedPercent, formatSpan } from './format'

it('keeps prices short, however small they are', () => {
  expect(formatPrice(1234.5)).toBe('$1,234.50')
  expect(formatPrice(0.000019423)).toBe('$0.00001942')
  expect(formatPrice(0.0000001)).toBe('$0.0000001')
  expect(formatPrice(0.00000001234)).toBe('$0.0₇1234')
  expect(formatPrice(0.00000000005619)).toBe('$0.0₁₀5619')
  expect(formatPrice(0)).toBe('$0.00')
})

it('keeps huge percentages readable', () => {
  expect(formatSignedPercent(41453.34)).toBe('+41,453%')
  expect(formatSignedPercent(-12.34)).toBe('-12.3%')
})

it('says long times in months and years', () => {
  const after = (days: number) =>
    formatSpan('2024-01-01T00:00:00Z', new Date(Date.UTC(2024, 0, 1 + days)).toISOString())
  expect([59, 61, 365, 729, 731, 1114].map(after)).toEqual([
    '59 days',
    '2 months',
    '11 months',
    '23 months',
    '2 years',
    '3 years',
  ])
})

it('writes cents in full', () => {
  expect([0.9, 972.3, 25, 85_000, 1_250_000].map(formatCompactUsd)).toEqual([
    '$0.90',
    '$972.30',
    '$25',
    '$85k',
    '$1.3m',
  ])
})
