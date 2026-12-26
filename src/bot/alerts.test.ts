import { afterEach, expect, it, vi } from 'vitest'
import { buyCoin, createAccount, sellPosition } from '../engine/account'
import { linkMaker } from './links'
import {
  describeActivity,
  describeAgreement,
  newActivity, sendAlert,
  toMessages,
} from './alerts'

const NOW = '2026-12-24T12:00:00.000Z'

afterEach(() => vi.unstubAllGlobals())

it('tells only what is new, oldest first', () => {
  const coin = {
    symbol: 'bonk',
    priceUsd: 1,
    liquidityUsd: null,
    marketCapUsd: null,
    trail: [1],
  }
  const before = { ...createAccount(), coins: { mint: coin } }
  const none = { takeProfitPct: 0, stopLossPct: 0 }
  const bought = buyCoin(before, 'a', 'mint', 50, none, NOW)
  const after = sellPosition(bought, 'a', NOW, 'you sold')
  const lines = newActivity(before, after).map((item) =>
    describeActivity(item, linkMaker({}), 'mint'),
  )
  expect(lines).toHaveLength(2)
  expect(lines[0]).toContain('paper buy: bonk for $50.00')
  expect(lines[0]).toContain('/koda/#/app/market/mint')
  expect(lines[1]).toContain('paper sell: bonk, -$')
  expect(newActivity(after, after)).toEqual([])
})

it('says when more than one of your traders bought a coin', () => {
  const at = NOW
  const account = {
    ...createAccount(),
    sightings: [
      { followId: 'a', coinId: 'mint', at },
      { followId: 'b', coinId: 'mint', at },
      { followId: 'a', coinId: 'other', at },
    ],
  }
  expect(describeAgreement(account, 'mint')).toContain('2 of your traders')
  expect(describeAgreement(account, 'other')).toBe('')
})

it('packs lines together without going over the limit', () => {
  expect(toMessages(['one', 'two'])).toEqual(['one\ntwo'])
  const messages = toMessages(Array.from({ length: 5 }, () => 'x'.repeat(900)))
  expect(messages).toHaveLength(3)
  expect(Math.max(...messages.map((text) => text.length))).toBeLessThan(2_000)
})

it('never pings people and never shows the secret address', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({ ok: true })
    .mockRejectedValueOnce(new Error('failed https://api.telegram.org/botSECRET'))
  vi.stubGlobal('fetch', fetcher)
  const problems = await sendAlert(
    {
      discordWebhook: 'https://discord.example/hook',
      telegramToken: 'SECRET',
      telegramChat: '1',
    },
    'bought @everyone',
  )
  const body = JSON.parse(fetcher.mock.calls[0][1].body as string)
  expect(body.allowed_mentions).toEqual({ parse: [] })
  expect(problems).toEqual(['telegram could not be reached'])
})

it('tries once more when a service asks for a rest', async () => {
  vi.useFakeTimers()
  const answers = [429, 204, 500, 500, 401]
  const fetcher = vi.fn(async () => new Response(null, { status: answers.shift() }))
  vi.stubGlobal('fetch', fetcher)
  const send = async () => {
    const sent = sendAlert({ discordWebhook: 'https://discord.example/hook' }, 'hi')
    await vi.runAllTimersAsync()
    return sent
  }
  expect(await send()).toEqual([])
  expect(await send()).toEqual(['discord answered 500'])
  // A wrong address stays wrong, so it is not asked again.
  expect(await send()).toEqual(['discord answered 401'])
  expect(fetcher).toHaveBeenCalledTimes(5)
  vi.useRealTimers()
})
