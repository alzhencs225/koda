import { getWallets } from '@wallet-standard/app'
import type { Wallet, WalletAccount } from '@wallet-standard/base'
import type {
  StandardConnectFeature,
  StandardDisconnectFeature,
  StandardEventsFeature,
} from '@wallet-standard/features'
import { useSyncExternalStore } from 'react'
import { vault } from '../state/vault'
import { toBase58 } from './addresses'

// One wallet connection for the whole app. koda remembers which wallet you
// linked, and asks that wallet again next time. koda never sees a key: it can only ask the wallet, and you answer there.

export type Connection =
  | { status: 'idle'; message?: string }
  | { status: 'connecting'; wallet: Wallet }
  | { status: 'connected'; wallet: Wallet; account: WalletAccount }

export type ConnectableWallet = Wallet & { features: StandardConnectFeature }

const SEND = 'solana:signAndSendTransaction'
const MAINNET = 'solana:mainnet'

interface SendFeature {
  signAndSendTransaction(input: {
    account: WalletAccount
    transaction: Uint8Array
    chain: typeof MAINNET
  }): Promise<readonly { signature: Uint8Array }[]>
}

const LINKED_KEY = 'koda_wallet'

const registry = getWallets()
const listeners = new Set<() => void>()
let connection: Connection = { status: 'idle' }
// Goes up on every attempt or cancel, so a late reply can be ignored.
let attempt = 0
let stopListening = () => {}

export const nameOf = (wallet: Wallet) => wallet.name.toLowerCase()

function publish(next: Connection) {
  connection = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const offRegister = registry.on('register', listener)
  const offUnregister = registry.on('unregister', listener)
  return () => {
    listeners.delete(listener)
    offRegister()
    offUnregister()
  }
}

function canConnect(wallet: Wallet): wallet is ConnectableWallet {
  return (
    'standard:connect' in wallet.features &&
    wallet.chains.some((chain) => chain.startsWith('solana:'))
  )
}

const findSolanaAccount = (accounts: readonly WalletAccount[]) =>
  accounts.find((account) =>
    account.chains.some((chain) => chain.startsWith('solana:')),
  )

export function useWallets(): ConnectableWallet[] {
  return useSyncExternalStore(subscribe, registry.get).filter(canConnect)
}

export const getConnection = () => connection

export function useConnection(): Connection {
  return useSyncExternalStore(subscribe, getConnection)
}

/** The connected address, or null. */
export const addressOf = (current: Connection) =>
  current.status === 'connected' ? current.account.address : null

/** Remembers the wallet's name, or forgets it with an empty one. */
function remember(name: string) {
  try {
    vault.setItem(LINKED_KEY, name)
  } catch {
    // Without storage you link it again next time.
  }
}

/** Links the wallet from last time again, without a popup. */
export function reconnect(): () => void {
  let stop = () => {}
  const look = () => {
    const name = vault.getItem(LINKED_KEY)
    if (!name || connection.status !== 'idle') return
    const wallet = registry.get().filter(canConnect).find((item) => item.name === name)
    if (!wallet) return
    stop()
    void connect(wallet, true)
  }
  // Some wallets show up a moment after the page.
  stop = registry.on('register', look)
  look()
  return () => stop()
}

/** A silent try never opens a popup. It only works if you linked it before. */
export async function connect(wallet: ConnectableWallet, silent = false) {
  attempt += 1
  const thisAttempt = attempt
  publish({ status: 'connecting', wallet })
  try {
    const { accounts } = await wallet.features[
      'standard:connect'
    ].connect(silent ? { silent } : undefined)
    if (thisAttempt !== attempt) return
    const account = findSolanaAccount(accounts)
    if (!account) {
      publish({
        status: 'idle',
        message: silent
          ? undefined
          : `${nameOf(wallet)} did not share a solana account.`,
      })
      return
    }
    publish({ status: 'connected', wallet, account })
    remember(wallet.name)
    followChanges(wallet)
  } catch {
    if (thisAttempt !== attempt) return
    publish({
      status: 'idle',
      message: silent
        ? undefined
        : `${nameOf(wallet)} did not connect. the request was declined or closed.`,
    })
  }
}

/** Follows account changes that happen inside the wallet itself. */
function followChanges(wallet: Wallet) {
  stopListening()
  if (!('standard:events' in wallet.features)) return
  const { on } = (wallet.features as StandardEventsFeature)['standard:events']
  stopListening = on('change', ({ accounts }) => {
    if (!accounts) return
    const account = findSolanaAccount(accounts)
    publish(
      account
        ? { status: 'connected', wallet, account }
        : { status: 'idle', message: 'wallet disconnected.' },
    )
  })
}

export function cancelConnect() {
  attempt += 1
  publish({ status: 'idle' })
}

export async function disconnect(wallet: Wallet) {
  attempt += 1
  stopListening()
  stopListening = () => {}
  publish({ status: 'idle', message: 'wallet disconnected.' })
  remember('')
  if (!('standard:disconnect' in wallet.features)) return
  try {
    await (wallet.features as StandardDisconnectFeature)[
      'standard:disconnect'
    ].disconnect()
  } catch {
    // koda.gg has already let go of the wallet, so there is nothing to undo.
  }
}

/** True when a wallet can send a trade after you approve it. */
export const canTrade = (current: Connection) =>
  current.status === 'connected' && SEND in current.wallet.features

/** You said no in the wallet, so nothing was sent. */
export class Declined extends Error {}

/** Opens the wallet's own window. Returns the signature once you approve. */
export async function askWallet(
  transaction: Uint8Array,
  address: string,
): Promise<string> {
  const current = connection
  if (current.status !== 'connected' || current.account.address !== address) {
    throw new Declined('your wallet changed, so nothing was sent')
  }
  const feature = (current.wallet.features as Record<string, unknown>)[
    SEND
  ] as SendFeature | undefined
  if (!feature) throw new Declined('this wallet cannot send trades')
  try {
    const [{ signature }] = await feature.signAndSendTransaction({
      account: current.account,
      transaction,
      chain: MAINNET,
    })
    return toBase58(signature)
  } catch (error) {
    const { code, message = '' } = error as { code?: number; message?: string }
    if (code === 4001 || /reject|declin|cancel|denied/i.test(message)) {
      throw new Declined('you said no in your wallet', { cause: error })
    }
    throw error
  }
}
