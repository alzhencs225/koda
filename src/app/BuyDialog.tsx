import { useState } from 'react'
import type { FormEvent } from 'react'
import AmountChips from '../components/AmountChips'
import Dialog from '../components/Dialog'
import PriceChart from '../components/PriceChart'
import TargetPicker from '../components/TargetPicker'
import {
  buyCoin,
  checkOwnBuy,
  COPY_GAP,
  openPositions,
  withPrice,
} from '../engine/account'
import { checkCoinRules } from '../engine/rules'
import { fetchQuotes } from '../live/services'
import type { CoinQuote } from '../live/services'
import { updateAccount } from '../state/store'
import type { Account, Mode, Targets } from '../types/koda'
import { formatCompactUsd, formatPrice, formatUsd } from '../utils/format'
import { parseAmount } from '../utils/validation'
import CoinFacts from './CoinFacts'
import LiveChart from './LiveChart'
import RealTicket from './RealTicket'

export interface PickedCoin {
  id: string
  quote: CoinQuote
  /** The market to draw the chart from, when it is known. */
  pool?: string
}

interface BuyDialogProps {
  mode: Mode
  account: Account
  coin: PickedCoin
  onClose: () => void
}

const SIZES = [25, 50, 100]

/** Buy a coin yourself, with the same targets a copied trade can have. */
function BuyDialog({ mode, account, coin, onClose }: BuyDialogProps) {
  const [size, setSize] = useState('50')
  const [targets, setTargets] = useState<Targets | null>({
    takeProfitPct: 0,
    stopLossPct: 50,
  })
  const [buying, setBuying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const known = account.coins[coin.id]
  const quote = known ?? coin.quote
  const amount = parseAmount(size)
  const problem =
    amount === null
      ? 'type an amount in dollars.'
      : checkOwnBuy(account, amount)
  const held = openPositions(account).filter((item) => item.coinId === coin.id)

  // Only the rules about the coin itself. There is no trader in this buy.
  const warnings = checkCoinRules(
    { ...quote, traderBuyUsd: Infinity, chasePct: 0 },
    account.rules,
  )

  async function handleBuy(event: FormEvent) {
    event.preventDefault()
    if (problem || amount === null || !targets) return
    setBuying(true)
    setError(null)
    try {
      const fresh =
        mode === 'live' ? (await fetchQuotes([coin.id]))[coin.id] : quote
      if (!fresh) throw new Error('no price')
      const now = new Date().toISOString()
      updateAccount(mode, (current) => {
        const before = current.coins[coin.id]
        const next =
          mode === 'practice' && before ? before : withPrice(before, fresh)
        return buyCoin(
          { ...current, coins: { ...current.coins, [coin.id]: next } },
          `own-${crypto.randomUUID()}`,
          coin.id,
          amount,
          targets,
          now,
        )
      })
      onClose()
    } catch {
      setError('could not get a fresh price, so nothing was bought. try again.')
      setBuying(false)
    }
  }

  return (
    <Dialog title={`buy ${quote.symbol}`} onClose={onClose}>
      <div className="copy-form coin-info">
        <dl className="facts">
          <div>
            <dt>price</dt>
            <dd>{formatPrice(quote.priceUsd)}</dd>
          </div>
          <div>
            <dt>total value</dt>
            <dd>{orUnknown(quote.marketCapUsd)}</dd>
          </div>
          <div>
            <dt>liquidity</dt>
            <dd>{orUnknown(quote.liquidityUsd)}</dd>
          </div>
        </dl>
        {mode === 'live' ? (
          <LiveChart
            mint={coin.id}
            pool={coin.pool}
            label={`${quote.symbol} price`}
          />
        ) : (
          known &&
          known.trail.length > 1 && (
            <PriceChart prices={known.trail} label={`${quote.symbol} price`} />
          )
        )}
        {mode === 'live' && (
          <CoinFacts account={account} mint={coin.id} pool={coin.pool} />
        )}

        {warnings.length > 0 && (
          <div className="heads-up">
            <strong>your rules would skip this one</strong>
            {warnings.map((warning) => (
              <p key={warning.text}>{warning.text}</p>
            ))}
          </div>
        )}

      </div>

      <form className="copy-form" onSubmit={handleBuy}>
        <fieldset>
          <legend>how much?</legend>
          <AmountChips
            unit="$"
            label="amount in dollars"
            options={SIZES}
            value={size}
            invalid={problem !== null}
            onChange={setSize}
          />
          {problem ? (
            <p className="error" role="alert">
              {problem}
            </p>
          ) : (
            <p className="fine">
              {formatUsd(account.cashUsd)} available
              {held.length > 0 && ', and you already hold this coin'}.
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>sell on its own at</legend>
          <TargetPicker
            start={{ takeProfitPct: 0, stopLossPct: 50 }}
            onChange={setTargets}
          />
        </fieldset>

        <p className="fine">
          you pay {COPY_GAP * 100}% over the price, because buying moves it.{' '}
          {!account.autopilot &&
            'autopilot is paused, so prices and targets stand still until you start it.'}
        </p>
        {mode === 'live' && (
          <RealTicket
            mint={coin.id}
            symbol={quote.symbol}
            amountUsd={amount}
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={buying || problem !== null || !targets}
          >
            {buying
              ? 'getting the price'
              : `${mode === 'live' ? 'paper buy' : 'buy'} ${problem || amount === null ? '' : formatUsd(amount)}`}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

const orUnknown = (value: number | null) =>
  value === null ? 'unknown' : formatCompactUsd(value)

export default BuyDialog
