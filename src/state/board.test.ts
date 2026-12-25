import { expect, it } from 'vitest'
import type { Report } from '../engine/report'
import { rankBoard, readBoard, withEntry } from './board'

const AT = '2026-12-25T12:00:00.000Z'
const report = (copyPct: number, verdict: Report['verdict']) =>
  ({
    rounds: [{ copyPct }, { copyPct }],
    finished: 2,
    won: 1,
    verdict,
  }) as unknown as Report

it('puts judged wallets first, then the best result per coin', () => {
  let board = withEntry([], 'small', report(900, 'too little to judge'), AT)
  board = withEntry(board, 'bad', report(-20, 'has warnings'), AT)
  board = withEntry(board, 'good', report(30, 'no warnings'), AT)
  expect(board.map((item) => item.wallet)).toEqual(['good', 'bad', 'small'])
})

it('keeps one place per wallet, with the newest result', () => {
  const first = withEntry([], 'a', report(30, 'no warnings'), AT)
  const second = withEntry(first, 'a', report(-5, 'has warnings'), AT)
  expect(second).toMatchObject([{ wallet: 'a', perCoinPct: -5 }])
  const empty = { ...report(1, 'no warnings'), rounds: [] }
  expect(withEntry(second, 'a', empty, AT)).toEqual([])
})

it('does not let one lucky coin win the first place', () => {
  const lucky = {
    ...report(0, 'no warnings'),
    rounds: [{ copyPct: 1_000 }, { copyPct: -3 }, { copyPct: -5 }],
  } as unknown as Report
  const board = withEntry([], 'lucky', lucky, AT)
  expect(board[0].perCoinPct).toBe(-3)
  const better = withEntry(board, 'steady', report(5, 'no warnings'), AT)
  expect(better[0].wallet).toBe('steady')
})

it('ignores damaged saved data', () => {
  expect(readBoard('nope')).toEqual([])
  expect(readBoard('{"a":1}')).toEqual([])
  expect(readBoard('[{"wallet":1}]')).toEqual([])
  const good = withEntry([], 'a'.repeat(40), report(30, 'no warnings'), AT)
  expect(readBoard(JSON.stringify(good))).toEqual(rankBoard(good))
})

it('still shows results that an older version saved', () => {
  const [entry] = withEntry([], 'a'.repeat(40), report(30, 'no warnings'), AT)
  const old = JSON.stringify([{ ...entry, verdict: 'worth a look' }])
  expect(readBoard(old)[0].verdict).toBe('no warnings')
})
