import { expect, it } from 'vitest'
import type { Follow } from '../types/koda'
import {
  checkRpcUrl,
  checkWalletAddress,
  isSignature,
  parseAmount,
} from './validation'

const ADDRESS = 'So11111111111111111111111111111111111111112'

it('accepts a well-formed address', () => {
  expect(checkWalletAddress(ADDRESS, [])).toBeNull()
})

it.each(['', 'abc', `0${ADDRESS.slice(1)}`, `${ADDRESS}11`])(
  'rejects %j',
  (address) => {
    expect(checkWalletAddress(address, [])).not.toBeNull()
  },
)

it('rejects a wallet you already copy', () => {
  const follow = { id: ADDRESS } as Follow
  expect(checkWalletAddress(ADDRESS, [follow])).toMatch(/already/)
})

it('parses amounts and rejects anything else', () => {
  expect(parseAmount(' $20,000 ')).toBe(20_000)
  expect(parseAmount('50%')).toBe(50)
  expect(parseAmount('1,234,567.5')).toBe(1_234_567.5)
  for (const bad of ['', '-5', '1e9', 'abc', '1.2.3', '1,5', '0,5', '0,500', '12,34,567']) {
    expect(parseAmount(bad)).toBeNull()
  }
})

it('accepts only an empty or https connection', () => {
  expect(checkRpcUrl('')).toBeNull()
  expect(checkRpcUrl('https://rpc.example.com')).toBeNull()
  expect(checkRpcUrl('http://rpc.example.com')).not.toBeNull()
  expect(checkRpcUrl('rpc.example.com')).not.toBeNull()
  expect(checkRpcUrl('https://rpc.example.com/?api-key=1')).toBeNull()
  for (const odd of [
    'https://user:secret@rpc.example.com',
    'https://rpc.example.com/#key',
    'javascript:alert(1)',
    'data:text/html,hi',
    `https://rpc.example.com/${'x'.repeat(600)}`,
  ]) {
    expect(checkRpcUrl(odd)).not.toBeNull()
  }
})

it('only makes links from real transaction names', () => {
  expect(isSignature('5'.repeat(88))).toBe(true)
  for (const odd of ['', '../account/x', 'a b', `${'5'.repeat(80)}?x=1`, 7]) {
    expect(isSignature(odd)).toBe(false)
  }
})
