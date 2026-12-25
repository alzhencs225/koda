import { expect, it } from 'vitest'
import { addressBytes, isOnCurve, toBase58, tokenAccountOf } from './addresses'
import { checkSwap } from './checkSwap'
import { checkPrice, readFill, readQuote } from './realTrade'
import { readMint, TOKEN_PROGRAM } from './services'

const answer = {
  outAmount: '311590000000',
  otherAmountThreshold: '308474100000',
  priceImpactPct: '0.0123',
  routePlan: ['Whirlpool', 'Raydium', 'Whirlpool'].map((label) => ({
    swapInfo: { label },
  })),
}

it('reads a quote, and refuses one with a fee or without coins', () => {
  const quote = readQuote(answer, '100', 200)
  expect(quote.impactPct).toBeCloseTo(1.23)
  expect(quote.route).toEqual(['whirlpool', 'raydium'])
  expect(() => readQuote({}, '1', 200)).toThrow('nobody trades')
  expect(() => readQuote({ ...answer, platformFee: { amount: '5' } }, '1', 200))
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

it('works out your own accounts without asking anyone', async () => {
  // A real owner and its real USDC account, read from Solana.
  const OWNER = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'
  const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const account = await tokenAccountOf(OWNER, usdc, TOKEN_PROGRAM)
  expect(account).toBe('2Y9hqDz7jcQUBNE4DqbMn6xomroFqmi7FdFZwEsdowkK')
  expect(isOnCurve(addressBytes(OWNER))).toBe(true)
  expect(isOnCurve(addressBytes(account))).toBe(false)
  expect(() => addressBytes('0OIl')).toThrow()
  expect(() => addressBytes('abc')).toThrow()
})

it('refuses prices far from the market', () => {
  // 1 SOL is $100 and a coin is $1, with 6 decimals.
  const quote = (coins: number) =>
    readQuote(
      { ...answer, outAmount: String(coins * 1e6), otherAmountThreshold: '1' },
      String(1e9),
      200,
    )
  const check = (coins: number, price?: number) => () =>
    checkPrice(quote(coins), 'buy', 6, price, 100)
  expect(check(98, 1)).not.toThrow()
  expect(check(80, 1)).toThrow('much worse')
  expect(check(98)).toThrow('no known market price')
})

it('finds the traps in a coin', () => {
  const mint = (extensions: object[], owner = TOKEN_PROGRAM) =>
    readMint({
      owner,
      data: { parsed: { type: 'mint', info: { decimals: 6, extensions } } },
    })
  expect(mint([])?.traps).toEqual([])
  expect(
    mint([
      { extension: 'permanentDelegate', state: { delegate: 'x' } },
      { extension: 'transferHook', state: { programId: null } },
      { extension: 'pausableConfig' },
    ])?.traps,
  ).toHaveLength(2)
  expect(mint([], 'some other program')).toBeNull()
})

// ------------------------------------------- the check before your wallet

const bytesOf = (value: bigint, length: number) =>
  Array.from({ length }, (_, i) => Number((value >> BigInt(8 * i)) & 255n))
const fake = (byte: number) => toBase58(new Uint8Array(32).fill(byte))

const wallet = fake(7)
const solAccount = fake(8)
const coinAccount = fake(9)
const KEYS = [
  wallet,
  solAccount,
  coinAccount,
  fake(66), // a thief
  '11111111111111111111111111111111',
  'ComputeBudget111111111111111111111111111111',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  'So11111111111111111111111111111111111111112',
]
const [ME, SOL, COIN, THIEF, SYSTEM, BUDGET, TOKEN, JUPITER, OPENER, STRANGE] =
  KEYS.keys()
/** An account from a lookup table, which has no address in the message. */
const HIDDEN = 40
type Step = [program: number, accounts: number[], data: number[]]

function transaction(steps: Step[], signers = 1): Uint8Array {
  return new Uint8Array([
    signers,
    ...new Array<number>(64 * signers).fill(0),
    128,
    signers,
    0,
    5,
    KEYS.length,
    ...KEYS.flatMap((key) => [...addressBytes(key)]),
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

const IN = 10_000_000n
const OUT = 555n
const ROUTE = [0xe5, 0x17, 0xcb, 0x97, 0x7a, 0xe3, 0xad, 0x2a]
const swap = (
  accounts = [TOKEN, ME, SOL, COIN, JUPITER],
  { amount = IN, out = OUT, slippage = 200n, fee = 0, kind = ROUTE } = {},
): Step => [
  JUPITER,
  accounts,
  [...kind, 1, 0, 0, 0, ...bytesOf(amount, 8), ...bytesOf(out, 8), ...bytesOf(slippage, 2), fee],
]
const pay = (lamports: bigint, to: number = SOL): Step => [
  SYSTEM,
  [ME, to],
  [...bytesOf(2n, 4), ...bytesOf(lamports, 8)],
]
const expected = {
  wallet,
  solAccount,
  fromAccount: solAccount,
  toAccount: coinAccount,
  amountIn: IN,
  amountOut: OUT,
  slippageBps: 200,
}
const check = (steps: Step[], signers = 1) => () =>
  checkSwap(transaction(steps, signers), expected)

it('lets a plain swap through', () => {
  expect(
    check([
      [OPENER, [ME, SOL, ME], [1]],
      pay(IN),
      [TOKEN, [SOL], [17]],
      [OPENER, [ME, COIN, ME], [1]],
      swap(),
      [TOKEN, [SOL, ME, ME], [9]],
    ]),
  ).not.toThrow()
})

it('refuses swaps that pay out to someone else', () => {
  expect(check([swap([TOKEN, ME, SOL, THIEF, JUPITER])])).toThrow('someone else')
  expect(check([swap([TOKEN, ME, SOL, HIDDEN, JUPITER])])).toThrow('someone else')
  expect(check([swap([TOKEN, ME, SOL, COIN, THIEF])])).toThrow('someone else')
  expect(check([swap([TOKEN, ME, SOL, COIN, HIDDEN])])).toThrow('someone else')
  expect(check([swap([TOKEN, ME, THIEF, COIN, JUPITER])])).toThrow('your account')
  expect(check([swap([TOKEN, THIEF, SOL, COIN, JUPITER])])).toThrow('your account')
})

it('refuses other amounts, prices, fees and kinds of swap', () => {
  expect(check([swap(undefined, { amount: IN + 1n })])).toThrow('amount')
  expect(check([swap(undefined, { out: OUT - 1n })])).toThrow('get less')
  expect(check([swap(undefined, { slippage: 9_000n })])).toThrow('get less')
  expect(check([swap(undefined, { fee: 1 })])).toThrow('fee')
  expect(check([swap(undefined, { kind: [1, 2, 3, 4, 5, 6, 7, 8] })])).toThrow(
    'kind of swap',
  )
})

it('refuses anything extra', () => {
  expect(check([pay(IN), swap(), pay(1n)])).toThrow('more sol')
  expect(check([pay(1n, THIEF), swap()])).toThrow('somewhere else')
  expect(check([swap(), swap()])).toThrow('one swap')
  expect(check([])).toThrow('one swap')
  expect(check([swap()], 2)).toThrow('your wallet alone')
  expect(check([swap(), [STRANGE, [ME], [1]]])).toThrow('does not know')
  // Moving coins, giving away control, and closing an account to a thief.
  for (const kind of [3, 4, 6, 9, 12]) {
    expect(check([swap(), [TOKEN, [SOL, THIEF, ME], [kind]]])).toThrow(
      'more than swap',
    )
  }
  expect(check([swap(), [TOKEN, [COIN, ME, ME], [9]]])).toThrow('more than swap')
  expect(check([swap(), [OPENER, [ME, THIEF, THIEF], [1]]])).toThrow('not yours')
  expect(check([swap(), [BUDGET, [], [3, ...bytesOf(9_000_000n, 8)]]])).toThrow(
    'tip',
  )
  expect(() =>
    checkSwap(transaction([swap()]).slice(0, 300), expected),
  ).toThrow('cut off')
})
