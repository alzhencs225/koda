import { expect, it } from 'vitest'
import { formatPrice, formatSignedPercent } from './format'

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
