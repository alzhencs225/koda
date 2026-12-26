import { expect, it, vi } from 'vitest'
import type { TradePath } from '../engine/replay'
import { plans } from './commands'

const WALLET = 'So11111111111111111111111111111111111111112'
const study = vi.hoisted(() => vi.fn())
const load = vi.hoisted(() => vi.fn())
vi.mock('../live/peekWallet', () => ({ studyWallet: study, REPORT_SIZE_USD: 50 }))
vi.mock('../live/pastRounds', () => ({ loadPast: load, MOST_ROUNDS: 8 }))

const round: TradePath = {
  mint: 'a',
  symbol: 'a',
  openedAt: '2026-01-02T12:00:00.000Z',
  endedAt: '2026-01-02T12:01:00.000Z',
  left: 0,
  entryUsd: 1,
  sales: [{ at: '2026-01-02T12:01:00.000Z', priceUsd: 2, share: 1 }],
}
const at = Date.parse(round.openedAt) / 1000
const bars = [1, 2].map((price, index) => ({
  at: at + index * 60,
  open: price,
  high: price,
  low: price,
  close: price,
}))

it('says what each plan would have made', async () => {
  study.mockResolvedValue({ rounds: [round] })
  load.mockImplementation(async (_, { onProgress }) => onProgress([{ round, bars }], 1))
  const text = await plans('', [WALLET])
  expect(text).toContain('the newest 1 of at most 8 trades')
  expect(text).toContain('only sell when they do: +$48.02, 1 of 1 won')
  expect(text.split('\n')).toHaveLength(8)
})

it('does one test at a time, and is ready again after a failure', async () => {
  let fail: (error: Error) => void = () => {}
  study.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
  const first = plans('', [WALLET])
  expect(await plans('', [WALLET])).toContain('still busy')
  fail(new Error('down'))
  expect(await first).toContain('could not read')
  load.mockImplementation(async (_, { onProgress }) => onProgress([], 1))
  study.mockResolvedValue({ rounds: [round] })
  expect(await plans('', [WALLET])).toContain('no old prices')
  expect(await plans('', ['nobody'])).toContain('wallet address')
})
