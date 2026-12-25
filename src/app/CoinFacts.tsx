import { useEffect, useState } from 'react'
import { saveFollow } from '../engine/account'
import { fetchBuyers, findPool } from '../live/scan'
import type { Buyer } from '../live/scan'
import { fetchMint } from '../live/services'
import type { MintFacts } from '../live/services'
import { getState, updateAccount } from '../state/store'
import type { Account, Follow, Mode } from '../types/koda'
import { formatSpan, formatUsd, shortAddress } from '../utils/format'
import CopyDialog from './CopyDialog'
import { newFollow } from './newFollow'
import WalletLook from './WalletLook'

interface CoinFactsProps {
  mode: Mode
  account: Account
  mint: string
  pool?: string
}

const SHOWN = 5

/**
 * Undefined while loading, null when it did not work. Without a key it does
 * not ask yet.
 */
function useAnswer<T>(ask: () => Promise<T>, key: string | null) {
  const [answer, setAnswer] = useState<{ key: string; value: T | null }>()
  useEffect(() => {
    if (key === null) return
    let gone = false
    ask()
      .then((value) => !gone && setAnswer({ key, value }))
      .catch(() => !gone && setAnswer({ key, value: null }))
    return () => {
      gone = true
    }
    // The key says when the question changes.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [key])
  return answer?.key === key ? answer.value : undefined
}

/** Can the maker still change the coin, and who is buying it right now? */
function CoinFacts({ mode, account, mint, pool }: CoinFactsProps) {
  const facts = useAnswer<MintFacts | null>(
    () => fetchMint(getState().rpcUrl, mint),
    mint,
  )
  const [open, setOpen] = useState(false)
  // Only asked for once you open the list, because the service is limited.
  const buyers = useAnswer<Buyer[]>(async () => {
    const market = pool ?? (await findPool(mint))
    return market ? fetchBuyers(market) : []
  }, open ? mint : null)
  const [looking, setLooking] = useState<string | null>(null)
  const [draft, setDraft] = useState<Follow | null>(null)
  const [now] = useState(() => new Date().toISOString())

  return (
    <>
      <ul className="checks" aria-label="safety checks">
        {facts ? (
          <>
            <li className={facts.canMint ? 'bad' : 'good'}>
              {facts.canMint
                ? 'the maker can still create more coins'
                : 'nobody can create more coins'}
            </li>
            <li className={facts.canFreeze ? 'bad' : 'good'}>
              {facts.canFreeze
                ? 'the maker can stop you from selling'
                : 'nobody can freeze your coins'}
            </li>
            {facts.traps.map((trap) => (
              <li key={trap} className="bad">
                {trap}
              </li>
            ))}
          </>
        ) : (
          <li>
            {facts === undefined
              ? 'checking the coin on solana.'
              : 'could not check this coin. be careful.'}
          </li>
        )}
      </ul>

      <details
        className="fold"
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>who is buying?</summary>
        {!buyers || buyers.length === 0 ? (
          <p className="fine" role="status">
            {buyers === undefined
              ? 'looking for buyers.'
              : buyers === null
                ? 'could not load the buyers. try again in a minute.'
                : 'no buys lately.'}
          </p>
        ) : (
          <>
            <ul className="rows buyers">
              {buyers.slice(0, SHOWN).map((buyer) => {
                const copied = account.follows.some(
                  (follow) => follow.id === buyer.wallet,
                )
                return (
                  <li key={buyer.wallet}>
                    <div>
                      <a
                        className="mono"
                        href={`https://solscan.io/account/${buyer.wallet}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {shortAddress(buyer.wallet)}
                      </a>
                      <p>
                        {formatUsd(buyer.spentUsd)} in {buyer.buys}{' '}
                        {buyer.buys === 1 ? 'buy' : 'buys'},{' '}
                        {formatSpan(buyer.at, now)} ago
                      </p>
                    </div>
                    <button
                      type="button"
                      className="small-button"
                      aria-label={`look at ${shortAddress(buyer.wallet)}`}
                      aria-expanded={looking === buyer.wallet}
                      onClick={() =>
                        setLooking(
                          looking === buyer.wallet ? null : buyer.wallet,
                        )
                      }
                    >
                      look
                    </button>
                    <button
                      type="button"
                      className="small-button"
                      aria-label={`copy ${shortAddress(buyer.wallet)}`}
                      disabled={copied}
                      onClick={() =>
                        setDraft(
                          newFollow(mode, buyer.wallet, shortAddress(buyer.wallet)),
                        )
                      }
                    >
                      {copied ? 'copied' : 'copy'}
                    </button>
                    {looking === buyer.wallet && (
                      <WalletLook address={buyer.wallet} />
                    )}
                  </li>
                )
              })}
            </ul>
            <p className="fine">
              the biggest spenders among the latest trades. some are bots, so
              look before you copy.
            </p>
          </>
        )}
      </details>

      {draft && (
        <CopyDialog
          mode={mode}
          follow={draft}
          isNew
          onClose={() => setDraft(null)}
          onSave={(follow) =>
            updateAccount(mode, (current) => saveFollow(current, follow))
          }
        />
      )}
    </>
  )
}

export default CoinFacts
