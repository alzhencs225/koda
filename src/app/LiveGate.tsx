import { addressOf, canTrade, useConnection } from '../live/wallet'
import { useBook } from '../state/realBook'
import { update } from '../state/store'
import RealSetup from './RealSetup'
import WalletConnectBar from './WalletConnectBar'

const WALLETS = [
  { name: 'phantom', url: 'https://phantom.com' },
  { name: 'solflare', url: 'https://solflare.com' },
  { name: 'backpack', url: 'https://backpack.app' },
]

/** Live mode starts here: link a wallet, then set limits. */
function LiveGate() {
  const connection = useConnection()
  const { agreed } = useBook()
  const linked = addressOf(connection) !== null

  return (
    <>
      <div className="page-head">
        <h1>live uses real sol.</h1>
        <p>
          link your own solana wallet, and koda prepares each trade for you. your
          wallet opens every time, and nothing moves until you approve it there.
        </p>
      </div>
      <ol className="gate">
        <li>
          <h2>get a wallet with some sol</h2>
          <p>
            make a new one just for koda, and put in only what you can lose.{' '}
            {WALLETS.map(({ name, url }, index) => (
              <span key={name}>
                {index > 0 && ', '}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {name}
                </a>
              </span>
            ))}{' '}
            all work. on a phone, open koda in the browser inside your wallet app.
          </p>
        </li>
        <li>
          <h2>link it</h2>
          <p>
            koda sees the address, never the keys. nobody from koda will ask for
            your seed phrase.
          </p>
          <WalletConnectBar />
          {linked && !canTrade(connection) && (
            <p className="error" role="alert">
              this wallet cannot send trades from a website. try another one.
            </p>
          )}
        </li>
        <li>
          <h2>set your limits</h2>
          {agreed ? (
            <p>your limits are saved.</p>
          ) : (
            <RealSetup confirmLabel="save limits" />
          )}
        </li>
      </ol>
      <p className="fine">
        not ready?{' '}
        <button
          type="button"
          className="link"
          onClick={() => update((state) => ({ ...state, mode: 'practice' }))}
        >
          practice with a pretend $1,000
        </button>{' '}
        on the same real market.
      </p>
    </>
  )
}

export default LiveGate
