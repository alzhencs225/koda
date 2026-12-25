import { expect, it } from 'vitest'
import { checkSwap, toBase58 } from './checkSwap'
import { readFill, readQuote } from './realTrade'

const answer = {
  outAmount: '311590000000',
  otherAmountThreshold: '308474100000',
  priceImpactPct: '0.0123',
  routePlan: ['Whirlpool', 'Raydium', 'Whirlpool'].map((label) => ({
    swapInfo: { label },
  })),
}

it('reads a quote, and refuses one with a fee or without coins', () => {
  const quote = readQuote(answer, '100')
  expect(quote.impactPct).toBeCloseTo(1.23)
  expect(quote.route).toEqual(['whirlpool', 'raydium'])
  expect(() => readQuote({}, '1')).toThrow('nobody trades')
  expect(() => readQuote({ ...answer, platformFee: { amount: '5' } }, '1'))
    .toThrow('fee')
})

it('writes addresses the way solana does', () => {
  expect(toBase58(new Uint8Array(32))).toBe('1'.repeat(32))
  expect(toBase58(new Uint8Array([0, 1, 0]))).toBe('15R')
})

it('reads what a trade really moved', () => {
  const amount = (value: string) => ({
    mint: 'coin',
    owner: 'me',
    uiTokenAmount: { amount: value },
  })
  const transaction = {
    meta: {
      err: null,
      preBalances: [9, 5_000],
      postBalances: [9, 3_000],
      preTokenBalances: [amount('10')],
      postTokenBalances: [amount('90071992547409931')],
    },
    transaction: { message: { accountKeys: [{ pubkey: 'x' }, { pubkey: 'me' }] } },
  }
  expect(readFill(transaction, 'me', 'coin')).toEqual({
    coins: '90071992547409921',
    lamports: -2_000,
  })
  const failed = { ...transaction, meta: { ...transaction.meta, err: 'x' } }
  expect(readFill(failed, 'me', 'coin')).toBeNull()
})

// ------------------------------------------- the check before your wallet

const bytesOf = (value: bigint, length: number) =>
  Array.from({ length }, (_, i) => Number((value >> BigInt(8 * i)) & 255n))
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function keyOf(text: string): number[] {
  let value = 0n
  for (const letter of text) value = value * 58n + BigInt(ALPHABET.indexOf(letter))
  return bytesOf(value, 32).reverse()
}

const ME = new Array<number>(32).fill(7)
const wallet = toBase58(new Uint8Array(ME))
const PROGRAMS = [
  '11111111111111111111111111111111',
  'ComputeBudget111111111111111111111111111111',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  'So11111111111111111111111111111111111111112',
]
const [SYSTEM, BUDGET, TOKEN, JUPITER, STRANGE] = [1, 2, 3, 4, 5]
type Step = [program: number, accounts: number[], data: number[]]

function transaction(steps: Step[], signers = 1): Uint8Array {
  return new Uint8Array([
    signers,
    ...new Array<number>(64 * signers).fill(0),
    128,
    signers,
    0,
    5,
    PROGRAMS.length + 1,
    ...ME,
    ...PROGRAMS.flatMap(keyOf),
    ...new Array<number>(32).fill(0),
    steps.length,
    ...steps.flatMap(([program, accounts, data]) => [
      program,
      accounts.length,
      ...accounts,
      data.length,
      ...data,
    ]),
    0,
  ])
}

const AMOUNT = 10_000_000n
const swap: Step = [JUPITER, [0], [...new Array<number>(8).fill(1), ...bytesOf(AMOUNT, 8)]]
const pay = (lamports: bigint): Step => [
  SYSTEM,
  [0, 1],
  [...bytesOf(2n, 4), ...bytesOf(lamports, 8)],
]
const check = (steps: Step[], paysWithSol = true, signers = 1) => () =>
  checkSwap(transaction(steps, signers), { wallet, amountIn: AMOUNT, paysWithSol })

it('lets a plain swap through', () => {
  expect(check([pay(AMOUNT), [TOKEN, [1], [17]], swap, [TOKEN, [1, 0, 0], [9]]]))
    .not.toThrow()
})

it('refuses anything else before your wallet sees it', () => {
  expect(check([pay(AMOUNT), swap, pay(1n)])).toThrow('more sol')
  expect(check([pay(1n), swap], false)).toThrow('more sol')
  expect(check([swap, swap])).toThrow('one swap')
  expect(check([])).toThrow('one swap')
  expect(check([swap], true, 2)).toThrow('your wallet alone')
  expect(check([swap, [STRANGE, [0], [1]]])).toThrow('does not know')
  // Moving coins, giving away control, and closing an account to a stranger.
  expect(check([swap, [TOKEN, [1, 2, 0], [3]]])).toThrow('more than swap')
  expect(check([swap, [TOKEN, [1, 2, 0], [4]]])).toThrow('more than swap')
  expect(check([swap, [TOKEN, [1, 2, 0], [9]]])).toThrow('more than swap')
  expect(check([swap, [BUDGET, [], [3, ...bytesOf(9_000_000n, 8)]]]))
    .toThrow('tip')
  const other: Step = [JUPITER, [0], new Array<number>(20).fill(3)]
  expect(check([other])).toThrow('amount is different')
  expect(() =>
    checkSwap(transaction([swap]).slice(0, 200), {
      wallet,
      amountIn: AMOUNT,
      paysWithSol: true,
    }),
  ).toThrow('cut off')
})
