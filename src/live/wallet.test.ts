import type { Wallet, WalletAccount } from '@wallet-standard/base'
import { beforeEach, expect, it, vi } from 'vitest'

const ONE = '9N7qyobodaWDmXdVbuMHSAg1zHZgxKy5SHWZexyVEvKn'
const TWO = '2Y9hqDz7jcQUBNE4DqbMn6xomroFqmi7FdFZwEsdowkK'

const saved = new Map<string, string>()
const wallets: Wallet[] = []
vi.mock('../state/vault', () => ({
  vault: {
    getItem: (name: string) => saved.get(name) ?? null,
    setItem: (name: string, text: string) => void saved.set(name, text),
  },
}))
vi.mock('@wallet-standard/app', () => ({
  getWallets: () => ({ get: () => wallets, on: () => () => {} }),
}))

const account = (address: string, chain = 'solana:mainnet') =>
  ({ address, chains: [chain] }) as unknown as WalletAccount

/** A pretend wallet that notes every time koda talks to it. */
function pretend(accounts: WalletAccount[], signature = new Uint8Array(64)) {
  const connect = vi.fn(async (_input?: { silent?: boolean }) => ({ accounts }))
  let hear: (event: { accounts?: WalletAccount[] }) => void = () => {}
  const wallet = {
    name: 'Pretend',
    chains: ['solana:mainnet'],
    features: {
      'standard:connect': { connect },
      'standard:events': {
        on: (_name: string, listener: typeof hear) => {
          hear = listener
          return () => {
            hear = () => {}
          }
        },
      },
      'solana:signAndSendTransaction': {
        signAndSendTransaction: async () => [{ signature }],
      },
    },
  } as unknown as Wallet
  wallets.push(wallet)
  return { wallet, connect, tell: (list: WalletAccount[]) => hear({ accounts: list }) }
}

const freshPage = () => {
  vi.resetModules()
  return import('./wallet')
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  saved.clear()
  wallets.length = 0
})

it('never asks a wallet that you did not link', async () => {
  const { connect } = pretend([account(ONE)])
  const page = await freshPage()
  page.reconnect()
  await settle()
  expect(connect).not.toHaveBeenCalled()
  // A name alone, as older versions saved it, is not enough either.
  saved.set('koda_wallet', 'Pretend')
  page.reconnect()
  await settle()
  expect(connect).not.toHaveBeenCalled()
})

it('links the same account again without a popup, and no other', async () => {
  const { wallet, connect } = pretend([account(ONE)])
  const first = await freshPage()
  await first.connect(wallet as never)
  expect(first.addressOf(first.getConnection())).toBe(ONE)

  const second = await freshPage()
  second.reconnect()
  await settle()
  expect(connect).toHaveBeenLastCalledWith({ silent: true })
  expect(second.addressOf(second.getConnection())).toBe(ONE)

  wallets.length = 0
  pretend([account(TWO)])
  const third = await freshPage()
  third.reconnect()
  await settle()
  expect(third.getConnection()).toMatchObject({
    status: 'idle',
    message: expect.stringContaining('another account'),
  })
})

it('only takes real addresses on the main network', async () => {
  const page = await freshPage()
  expect(page.pickAccount([account(ONE, 'solana:devnet')])).toBeUndefined()
  expect(page.pickAccount([account('javascript:alert(1)')])).toBeUndefined()
  const both = [account(ONE), account(TWO)]
  expect(page.pickAccount(both, TWO)?.address).toBe(TWO)
  expect(page.pickAccount(both)?.address).toBe(ONE)
})

it('stops listening once the wallet let go', async () => {
  const { wallet, tell } = pretend([account(ONE)])
  const page = await freshPage()
  await page.connect(wallet as never)
  tell([account(TWO), account(ONE)])
  expect(page.addressOf(page.getConnection())).toBe(ONE)
  tell([])
  expect(page.getConnection().status).toBe('idle')
  tell([account(ONE)])
  expect(page.getConnection().status).toBe('idle')
})

it('does not take an odd answer as proof that a trade was sent', async () => {
  const { wallet } = pretend([account(ONE)], new Uint8Array(3))
  const page = await freshPage()
  await page.connect(wallet as never)
  await expect(page.askWallet(new Uint8Array(1), ONE)).rejects.toThrow('usable')
  await expect(page.askWallet(new Uint8Array(1), TWO)).rejects.toThrow('changed')
})
