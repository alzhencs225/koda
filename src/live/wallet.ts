import { getWallets } from '@wallet-standard/app'
import type { Wallet, WalletAccount } from '@wallet-standard/base'
import type {
  StandardConnectFeature,
  StandardDisconnectFeature,
  StandardEventsFeature,
} from '@wallet-standard/features'
import { useSyncExternalStore } from 'react'
import { vault } from '../state/vault'
import { cleanText } from '../utils/clean'
import { isSolanaAddress } from '../utils/validation'
import { toBase58 } from './addresses'

// One wallet connection for the whole app. Nothing here runs by itself: a wallet
// is asked for the first time when you click connect, and only live mode links
// it again later. koda never sees a key. It can only ask, and you answer in the
// wallet.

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

/** A browser extension chose this name, so it is cleaned like other text. */
export const nameOf = (wallet: Wallet) =>
  cleanText(wallet.name, 30).toLowerCase() || 'unnamed wallet'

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
    wallet.chains.includes(MAINNET)
  )
}

/** An account on the real Solana, and the wanted one when it is there. */
export function pickAccount(
  accounts: readonly WalletAccount[],
  wanted?: string,
): WalletAccount | undefined {
  const usable = accounts.filter(
    ({ address, chains }) => chains.includes(MAINNET) && isSolanaAddress(address),
  )
  return usable.find(({ address }) => address === wanted) ?? usable[0]
}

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

interface Linked {
  name: string
  address: string
}

/** Remembers the wallet and the account you picked, or forgets both. */
function remember(linked: Linked | null) {
  try {
    vault.setItem(LINKED_KEY, linked ? JSON.stringify(linked) : '')
  } catch {
    // Without storage you link it again next time.
  }
}

/** Null when nothing is linked. Older versions saved only a name: ask again. */
export function readLinked(text: string | null): Linked | null {
  try {
    const { name, address } = JSON.parse(text || 'null') as Partial<Linked>
    return typeof name === 'string' && address && isSolanaAddress(address)
      ? { name, address }
      : null
  } catch {
    return null
  }
}

/**
 * Links the wallet from last time again, without a popup. Only for live mode, so
 * practice never talks to a wallet.
 */
export function reconnect(): () => void {
  let stop = () => {}
  const look = () => {
    const linked = readLinked(vault.getItem(LINKED_KEY))
    if (!linked || connection.status !== 'idle') return
    const wallet = registry
      .get()
      .filter(canConnect)
      .find((item) => item.name === linked.name)
    if (!wallet) return
    stop()
    void connect(wallet, linked.address)
  }
  // Some wallets show up a moment after the page.
  stop = registry.on('register', look)
  look()
  return () => stop()
}

/**
 * With the address from last time it is a silent try: no popup, and only that
 * same account counts.
 */
export async function connect(wallet: ConnectableWallet, address?: string) {
  const silent = address !== undefined
  letGo()
  attempt += 1
  const thisAttempt = attempt
  publish({ status: 'connecting', wallet })
  try {
    const { accounts } = await wallet.features[
      'standard:connect'
    ].connect(silent ? { silent } : undefined)
    if (thisAttempt !== attempt) return
    const account = pickAccount(accounts, address)
    if (silent && account && account.address !== address) {
      publish({
        status: 'idle',
        message: `${nameOf(wallet)} has another account open now. connect it again to use it.`,
      })
      return
    }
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
    remember({ name: wallet.name, address: account.address })
    followChanges(wallet, account.address)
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
function followChanges(wallet: Wallet, first: string) {
  let address = first
  if (!('standard:events' in wallet.features)) return
  const { on } = (wallet.features as StandardEventsFeature)['standard:events']
  stopListening = on('change', ({ accounts }) => {
    if (!accounts) return
    const account = pickAccount(accounts, address)
    if (!account) {
      // Coming back needs a new click.
      letGo()
      publish({ status: 'idle', message: 'wallet disconnected.' })
      return
    }
    address = account.address
    publish({ status: 'connected', wallet, account })
    remember({ name: wallet.name, address })
  })
}

/** Stops hearing from the wallet that was linked before. */
function letGo() {
  stopListening()
  stopListening = () => {}
}

export function cancelConnect() {
  attempt += 1
  publish({ status: 'idle' })
}

export async function disconnect(wallet: Wallet) {
  attempt += 1
  letGo()
  publish({ status: 'idle', message: 'wallet disconnected.' })
  remember(null)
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
    // Anything else is no proof that it was sent.
    if (signature.length !== 64) throw new Error('no usable answer')
    return toBase58(signature)
  } catch (error) {
    const { code, message = '' } = error as { code?: number; message?: string }
    if (code === 4001 || /reject|declin|cancel|denied/i.test(message)) {
      throw new Declined('you said no in your wallet', { cause: error })
    }
    throw error
  }
}
