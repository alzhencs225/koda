import { expect, it, vi } from 'vitest'
import { toMessages } from './alerts'
import { report } from './commands'
import { linkMaker } from './links'

const WALLET = '9HUmkxpDV8G9aBRKzaPEgGezpzZrB3zK5bH6z4JKYz9b'
const study = vi.hoisted(() => vi.fn())
vi.mock('../live/peekWallet', () => ({ studyWallet: study, REPORT_SIZE_USD: 50 }))

it('ends a report with a link to the trader', async () => {
  study.mockResolvedValue({
    rounds: [{}],
    finished: 1,
    won: 1,
    copyUsd: 5,
    warnings: [],
    unread: 0,
    verdict: 'too little to judge',
  })
  const text = await report('', [WALLET], linkMaker({}))
  expect(text).toContain(`koda/#/app/traders/${WALLET}`)
  expect(await report('', [WALLET])).not.toContain('#/app')
  expect(await report('', ['nobody'], linkMaker({}))).toContain('wallet address')
})

it('cuts a long answer into messages that arrive', () => {
  const lines = Array.from({ length: 200 }, (_, i) => `trader ${i}, copied since a while`)
  const parts = toMessages(lines)
  expect(parts.length).toBeGreaterThan(1)
  expect(Math.max(...parts.map((part) => part.length))).toBeLessThan(2_000)
  expect(parts.join('\n')).toBe(lines.join('\n'))
})
