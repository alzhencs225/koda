import { useState } from 'react'
import { fetchMint } from '../live/services'
import { LAMPORTS, quoteBuy } from '../live/realTrade'
import type { SwapQuote } from '../live/realTrade'
import { getState } from '../state/store'

interface RealQuoteProps {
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

/** What you would really get, asked from Jupiter. Nothing is bought here. */
function RealQuote({ mint, symbol, amountUsd }: RealQuoteProps) {
  const [found, setFound] = useState<Shown>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const shown = found?.usd === amountUsd ? found : undefined

  async function handleAsk(usd: number) {
    setBusy(true)
    setError(null)
    try {
      const [quote, facts] = await Promise.all([
        quoteBuy(mint, usd),
        fetchMint(getState().rpcUrl, mint),
      ])
      if (!facts) throw new Error('this coin could not be checked')
      setFound({ usd, quote, decimals: facts.decimals })
    } catch (problem) {
      setError(`${(problem as Error).message.toLowerCase()}.`)
    }
    setBusy(false)
  }

  const amount = (text: string) =>
    `${coins.format(Number(text) / 10 ** (shown?.decimals ?? 0))} ${symbol}`

  return (
    <>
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
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="small-button"
        disabled={busy || amountUsd === null}
        onClick={() => amountUsd !== null && handleAsk(amountUsd)}
      >
        {busy ? 'asking jupiter' : 'check what you get'}
      </button>
    </>
  )
}

export default RealQuote
