import {
  cancelConnect,
  connect,
  disconnect,
  nameOf,
  useConnection,
  useWallets,
} from '../live/wallet'
import { shortAddress } from '../utils/format'

/** Connects a wallet, and shows which one is connected. */
function WalletConnectBar() {
  const wallets = useWallets()
  const connection = useConnection()

  if (connection.status === 'connected') {
    const { wallet, account } = connection
    return (
      <div className="wallet-bar">
        <span>
          {nameOf(wallet)}{' '}
          <span className="mono" title={account.address}>
            {shortAddress(account.address)}
          </span>
        </span>
        <button type="button" onClick={() => disconnect(wallet)}>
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
        <button type="button" onClick={cancelConnect}>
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
