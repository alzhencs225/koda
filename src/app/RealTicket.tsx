import { useState } from 'react'
import { fetchMint } from '../live/services'
import { LAMPORTS, quoteBuy } from '../live/realTrade'
import type { SwapQuote } from '../live/realTrade'
import { buyReal } from '../live/runReal'
import { canTrade, useConnection } from '../live/wallet'
import { useBook } from '../state/realBook'
import { getState } from '../state/store'
import { formatUsd } from '../utils/format'
import RealSetup from './RealSetup'

interface RealTicketProps {
  mint: string
  symbol: string
  /** Null while the typed amount is not valid. */
  amountUsd: number | null
}

interface Shown {
  usd: number
  quote: SwapQuote
  decimals: number
}

const coins = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5 })

/** Buy this coin with real money. Your wallet asks you before it happens. */
function RealTicket({ mint, symbol, amountUsd }: RealTicketProps) {
  const book = useBook()
  const ready = canTrade(useConnection()) && book.agreed
  const [found, setFound] = useState<Shown>()
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const [setup, setSetup] = useState(false)
  const shown = found?.usd === amountUsd ? found : undefined

  async function handle(label: string, work: () => Promise<void>) {
    setBusy(label)
    setNote(null)
    try {
      await work()
    } catch (error) {
      setNote({ text: `${(error as Error).message.toLowerCase()}.`, bad: true })
    }
    setBusy(null)
  }

  const handleAsk = (usd: number) =>
    handle('asking jupiter', async () => {
      const [quote, facts] = await Promise.all([
        quoteBuy(mint, usd),
        fetchMint(getState().rpcUrl, mint),
      ])
      if (!facts) throw new Error('this coin could not be checked')
      setFound({ usd, quote, decimals: facts.decimals })
    })

  const handleBuy = (usd: number) =>
    handle('look at your wallet', async () => {
      await buyReal({ mint, symbol, usd })
      setNote({
        text: 'sent. the autopilot page shows how it went.',
        bad: false,
      })
    })

  const amount = (text: string) =>
    `${coins.format(Number(text) / 10 ** (shown?.decimals ?? 0))} ${symbol}`

  return (
    <details className="fold">
      <summary>buy with real money</summary>
      {shown && (
        <>
          <dl className="facts">
            <div>
              <dt>you pay</dt>
              <dd>{coins.format(Number(shown.quote.amountIn) / LAMPORTS)} sol</dd>
            </div>
            <div>
              <dt>you get about</dt>
              <dd>{amount(shown.quote.amountOut)}</dd>
            </div>
            <div>
              <dt>at least</dt>
              <dd>{amount(shown.quote.amountOutMin)}</dd>
            </div>
            <div>
              <dt>your buy moves the price</dt>
              <dd className={shown.quote.impactPct > 3 ? 'loss' : undefined}>
                {shown.quote.impactPct.toFixed(2)}%
              </dd>
            </div>
          </dl>
          <p className="fine">
            {shown.quote.route.length > 0 &&
              `goes through ${shown.quote.route.join(', ')}. `}
            koda takes no fee. network fees are extra. the price is checked
            again when you buy.
          </p>
        </>
      )}
      {note && (
        <p className={note.bad ? 'error' : 'fine'} role="status">
          {note.text}
        </p>
      )}
      <div className="list-foot">
        <button
          type="button"
          disabled={busy !== null || amountUsd === null}
          onClick={() => amountUsd !== null && handleAsk(amountUsd)}
        >
          check the real price
          {amountUsd !== null && ` for ${formatUsd(amountUsd)}`}
        </button>
        {!ready ? (
          <button type="button" onClick={() => setSetup(true)}>
            set up real money
          </button>
        ) : (
          <button
            type="button"
            disabled={busy !== null || !shown}
            onClick={() => shown && handleBuy(shown.usd)}
          >
            {busy ?? `real buy ${symbol}`}
          </button>
        )}
      </div>
      {setup && <RealSetup onClose={() => setSetup(false)} />}
    </details>
  )
}

export default RealTicket
