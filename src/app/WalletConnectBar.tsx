import { getWallets } from '@wallet-standard/app'
import type { Wallet, WalletAccount } from '@wallet-standard/base'
import type {
  StandardConnectFeature,
  StandardDisconnectFeature,
  StandardEventsFeature,
} from '@wallet-standard/features'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { shortAddress } from '../utils/format'

type Connection =
  | { status: 'idle'; message?: string }
  | { status: 'connecting'; wallet: Wallet }
  | { status: 'connected'; wallet: Wallet; address: string }

type ConnectableWallet = Wallet & { features: StandardConnectFeature }

const registry = getWallets()

const nameOf = (wallet: Wallet) => wallet.name.toLowerCase()

function subscribe(onChange: () => void): () => void {
  const offRegister = registry.on('register', onChange)
  const offUnregister = registry.on('unregister', onChange)
  return () => {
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

function findSolanaAccount(
  accounts: readonly WalletAccount[],
): WalletAccount | undefined {
  return accounts.find((account) =>
    account.chains.some((chain) => chain.startsWith('solana:')),
  )
}

/**
 * Connects a wallet only to show its address. It never asks for a signature
 * or a transaction, and the connection is not saved.
 */
function WalletConnectBar() {
  const wallets = useSyncExternalStore(subscribe, registry.get).filter(
    canConnect,
  )
  const [connection, setConnection] = useState<Connection>({ status: 'idle' })
  // Goes up on every attempt or cancel, so a late reply can be ignored.
  const attempt = useRef(0)
  const connectedWallet =
    connection.status === 'connected' ? connection.wallet : null

  // Follow account changes that happen inside the wallet itself.
  useEffect(() => {
    if (!connectedWallet || !('standard:events' in connectedWallet.features)) {
      return
    }
    const { on } = (connectedWallet.features as StandardEventsFeature)[
      'standard:events'
    ]
    return on('change', ({ accounts }) => {
      if (!accounts) return
      const account = findSolanaAccount(accounts)
      setConnection(
        account
          ? {
              status: 'connected',
              wallet: connectedWallet,
              address: account.address,
            }
          : { status: 'idle', message: 'wallet disconnected.' },
      )
    })
  }, [connectedWallet])

  async function connect(wallet: ConnectableWallet) {
    attempt.current += 1
    const thisAttempt = attempt.current
    setConnection({ status: 'connecting', wallet })
    try {
      const { accounts } = await wallet.features['standard:connect'].connect()
      if (thisAttempt !== attempt.current) return
      const account = findSolanaAccount(accounts)
      setConnection(
        account
          ? { status: 'connected', wallet, address: account.address }
          : {
              status: 'idle',
              message: `${nameOf(wallet)} did not share a solana account.`,
            },
      )
    } catch {
      if (thisAttempt !== attempt.current) return
      setConnection({
        status: 'idle',
        message: `${nameOf(wallet)} did not connect. the request was declined or closed.`,
      })
    }
  }

  async function disconnect(wallet: Wallet) {
    setConnection({ status: 'idle', message: 'wallet disconnected.' })
    if (!('standard:disconnect' in wallet.features)) return
    try {
      await (wallet.features as StandardDisconnectFeature)[
        'standard:disconnect'
      ].disconnect()
    } catch {
      // koda.gg has already let go of the wallet, so there is nothing to undo.
    }
  }

  if (connection.status === 'connected') {
    return (
      <div className="wallet-bar">
        <span>
          {nameOf(connection.wallet)}{' '}
          <span className="mono" title={connection.address}>
            {shortAddress(connection.address)}
          </span>
        </span>
        <button type="button" onClick={() => disconnect(connection.wallet)}>
          disconnect
        </button>
      </div>
    )
  }

  if (connection.status === 'connecting') {
    return (
      <div className="wallet-bar">
        <span role="status">
          waiting for {nameOf(connection.wallet)}. check its popup.
        </span>
        <button
          type="button"
          onClick={() => {
            attempt.current += 1
            setConnection({ status: 'idle' })
          }}
        >
          cancel
        </button>
      </div>
    )
  }

  return (
    <div className="wallet-bar">
      <span role="status">
        {connection.message ??
          (wallets.length > 0
            ? 'choose a wallet to connect.'
            : 'no solana wallet found in this browser. koda works without one.')}
      </span>
      {wallets.map((wallet) => (
        <button
          key={wallet.name}
          type="button"
          onClick={() => connect(wallet)}
        >
          connect {nameOf(wallet)}
        </button>
      ))}
    </div>
  )
}

export default WalletConnectBar
