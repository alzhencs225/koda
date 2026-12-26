import { describe, expect, it } from 'vitest'
import { buyCoin, firstFollow, sellShare } from '../engine/account'
import { createDefaultState } from '../state/storage'
import type { Position } from '../types/koda'
import type { RealTrade } from '../engine/realPlan'
import { findFinished, realToCsv, toCsv } from './finished'
import { sameSettings } from './newFollow'

const AT = '2026-12-25T12:00:00.000Z'

function sold(id: string, symbol: string, priceNow: number, note?: string): Position {
  const coin = { symbol, priceUsd: 1, liquidityUsd: null, marketCapUsd: null, trail: [] }
  const start = { ...createDefaultState().practice, coins: { [symbol]: coin } }
  const targets = { takeProfitPct: 0, stopLossPct: 0 }
  const bought = buyCoin(start, id, symbol, 50, targets, AT)
  const later = { ...bought, coins: { [symbol]: { ...coin, priceUsd: priceNow } } }
  const [position] = sellShare(later, id, 1, AT, 'you sold it').positions
  return { ...position, ...(note && { note }) }
}

describe('finding finished trades', () => {
  const trades = [sold('1', 'bonk', 3), sold('2', 'wif', 0.5, 'Too late'), sold('3', 'popcat', 2)]
  const names = (list: Position[]) => list.map((item) => item.symbol)

  it('looks at the result', () => {
    expect(names(findFinished(trades, 'all', ''))).toEqual(['bonk', 'wif', 'popcat'])
    expect(names(findFinished(trades, 'won', ''))).toEqual(['bonk', 'popcat'])
    expect(names(findFinished(trades, 'lost', ''))).toEqual(['wif'])
  })

  it('looks for coins, traders and notes, also in capitals', () => {
    expect(names(findFinished(trades, 'all', ' BON'))).toEqual(['bonk'])
    expect(names(findFinished(trades, 'all', 'too late'))).toEqual(['wif'])
    expect(findFinished(trades, 'all', 'you')).toHaveLength(3)
    expect(findFinished(trades, 'won', 'wif')).toEqual([])
  })

  it('writes a file that a spreadsheet cannot run', () => {
    const [, line] = toCsv([sold('1', 'bonk', 2, '=1+1 "x"')]).split('\r\n')
    expect(line).toContain(`"'=1+1 ""x"""`)
  })
})

it('writes real trades with the exact change in sol', () => {
  const buy: RealTrade = {
    id: '1',
    at: AT,
    side: 'buy',
    wallet: 'w',
    mint: 'm',
    symbol: '=bonk',
    usd: 5,
    status: 'done',
    signature: 's',
    lamports: -25_005_000,
  }
  const lines = realToCsv([buy, { ...buy, status: 'declined', lamports: undefined }]).split('\r\n')
  expect(lines).toHaveLength(3)
  expect(lines[1]).toContain(`"'=bonk","m","done",-0.025005,5,"s"`)
  expect(lines[2]).toContain('"declined","",5')
})

it('gives a new trader the settings of another, but not the name', () => {
  const other = { ...firstFollow('b', 'anna', 20), active: false, maxDayBuys: 3, trailPct: 15 }
  expect(sameSettings(firstFollow('a', 'new one', 50), other)).toEqual({
    ...other,
    id: 'a',
    name: 'new one',
    active: true,
  })
})
