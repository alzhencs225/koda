import { afterEach, expect, it, vi } from 'vitest'
import { fetchHeld } from './services'

afterEach(() => vi.unstubAllGlobals())
const answer = (result: unknown) =>
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(JSON.stringify({ result }))),
  )
const holding = (amount: unknown) => ({
  value: { data: { parsed: { info: { tokenAmount: { amount } } } } },
})

it('reads how much of a coin is left in a wallet', async () => {
  answer(holding('252418177686'))
  expect(await fetchHeld('', 'account')).toBe(252418177686n)
  answer({ value: null })
  expect(await fetchHeld('', 'account')).toBe(0n)
})

it('never guesses when the answer is unclear', async () => {
  answer(holding(undefined))
  await expect(fetchHeld('', 'account')).rejects.toThrow('unclear')
  answer({ value: { data: {} } })
  await expect(fetchHeld('', 'account')).rejects.toThrow('unclear')
})
