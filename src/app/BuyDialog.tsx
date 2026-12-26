import { useState } from 'react'
import type { FormEvent } from 'react'
import AmountChips from '../components/AmountChips'
import Dialog from '../components/Dialog'
import TargetPicker from '../components/TargetPicker'
import {
  buyCoin,
  buyPrice,
  checkOwnBuy,
  isDead,
  openPositions,
  withPrice,
} from '../engine/account'
import { MAX_ORDERS, ordersOf, placeOrder } from '../engine/orders'
import { checkRealBuy } from '../engine/realPlan'
import { checkCoinRules } from '../engine/rules'
import {
  isWatching,
  MAX_WATCHED,
  toggleWatch,
  watchedOf,
} from '../engine/watchlist'
import { buyOwn } from '../live/liveWallet'
import { fetchQuotes } from '../live/services'
import type { CoinQuote } from '../live/services'
import { useBook } from '../state/realBook'
import { update, updateAccount, useKoda } from '../state/store'
import type { Account, Mode, Targets } from '../types/koda'
import { formatCompactUsd, formatPrice, formatUsd, percentOf } from '../utils/format'
import { parseAmount } from '../utils/validation'
import CoinFacts from './CoinFacts'
import LiveChart from './LiveChart'
import RealQuote from './RealQuote'

export interface PickedCoin {
  id: string
  quote: CoinQuote
  /** The market to draw the chart from, when it is known. */
  pool?: string
  /** Opened by a link, and not picked here. */
  linked?: boolean
}

interface BuyDialogProps {
  mode: Mode
  account: Account
  coin: PickedCoin
  onClose: () => void
}

const SIZES = { practice: [25, 50, 100], live: [2, 5, 10] }

/** Buy a coin yourself, with the same targets a copied trade can have. */
function BuyDialog({ mode, account, coin, onClose }: BuyDialogProps) {
  const book = useBook()
  const { state } = useKoda()
  const watching = isWatching(state, coin.id)
  const watchFull = !watching && watchedOf(state).length >= MAX_WATCHED
  const [openedAt] = useState(() => new Date().toISOString())
  const [size, setSize] = useState(
    mode === 'live' ? String(book.maxTradeUsd) : '50',
  )
  const [targets, setTargets] = useState<Targets | null>({
    takeProfitPct: 0,
    stopLossPct: 50,
  })
  const [drop, setDrop] = useState<string | null>(null)
  const [buying, setBuying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const known = account.coins[coin.id]
  const quote = known ?? coin.quote
  const amount = parseAmount(size)
  const limit =
    mode === 'live' && amount !== null
      ? checkRealBuy(book, amount, openedAt)
      : null
  const problem =
    amount === null
      ? 'type an amount in dollars.'
      : limit
        ? `${limit}.`
        : checkOwnBuy(account, amount)
  const dropPct = drop === null ? null : parseAmount(drop)
  const dropProblem =
    drop === null
      ? null
      : dropPct === null || dropPct < 1 || dropPct > 99
        ? 'type a fall from 1 to 99 percent.'
        : ordersOf(account).length >= MAX_ORDERS
          ? `you already have ${MAX_ORDERS} orders waiting.`
          : null
  const dead = isDead(quote)
  /** What this buy costs above the price you see, in percent. */
  const extraPct = dead
    ? null
    : percentOf(
        buyPrice(account, { ...quote, trail: [] }, amount ?? 0) /
          quote.priceUsd -
          1,
      )
  const held = openPositions(account).filter((item) => item.coinId === coin.id)

  // Only the rules about the coin itself. There is no trader in this buy.
  const warnings = checkCoinRules(
    { ...quote, traderBuyUsd: Infinity, chasePct: 0 },
    account.rules,
  )

  async function handleBuy(event: FormEvent) {
    event.preventDefault()
    if (dead || problem || dropProblem || amount === null || !targets) return
    setBuying(true)
    setError(null)
    if (mode === 'live') {
      try {
        await buyOwn(coin.id, quote.symbol, amount, targets)
        onClose()
      } catch (reason) {
        setError(`${(reason as Error).message.toLowerCase()}.`)
        setBuying(false)
      }
      return
    }
    try {
      const fresh = (await fetchQuotes([coin.id]))[coin.id]
      if (!fresh) throw new Error('no price')
      const now = new Date().toISOString()
      let made = false
      updateAccount('practice', (current) => {
        const next = withPrice(current.coins[coin.id], fresh)
        const priced = { ...current, coins: { ...current.coins, [coin.id]: next } }
        const id = `own-${crypto.randomUUID()}`
        if (dropPct !== null) {
          const order = { id, coinId: coin.id, sizeUsd: amount, dropPct }
          const waiting = placeOrder(priced, order, targets, now)
          made = waiting !== priced
          return made ? waiting : current
        }
        const bought = buyCoin(priced, id, coin.id, amount, targets, now)
        made = bought !== priced
        return made ? bought : current
      })
      if (made) return onClose()
      setError(
        'the market changed while this was open, so nothing was bought. close it and look again.',
      )
      setBuying(false)
    } catch {
      setError('could not get a fresh price, so nothing was bought. try again.')
      setBuying(false)
    }
  }

  return (
    <Dialog title={quote.symbol} onClose={onClose}>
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
        <button
          type="button"
          className="small-button watch-button"
          aria-pressed={watching}
          disabled={watchFull}
          onClick={() =>
            update((current) =>
              toggleWatch(
                current,
                { id: coin.id, symbol: quote.symbol, priceUsd: quote.priceUsd },
                new Date().toISOString(),
              ),
            )
          }
        >
          {watching
            ? 'on your watchlist'
            : watchFull
              ? 'your watchlist is full'
              : 'add to watchlist'}
        </button>
        <LiveChart
          mint={coin.id}
          pool={coin.pool}
          label={`${quote.symbol} price`}
        />
        <CoinFacts
          mode={mode}
          account={account}
          mint={coin.id}
          pool={coin.pool}
        />

        {coin.linked && (
          <div className="heads-up">
            <strong>a link opened this coin</strong>
            <p>
              nothing is bought yet. anyone can make a link, so check that this
              is the coin you expect: <span className="mono">{coin.id}</span>
            </p>
          </div>
        )}
        {dead ? (
          <div className="heads-up">
            <strong>you cannot buy this one</strong>
            <p>
              there is almost no money left in its market, so you could not sell
              it again.
            </p>
          </div>
        ) : warnings.length > 0 && (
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
            options={SIZES[mode]}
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

        {mode === 'practice' && (
          <fieldset>
            <legend>when?</legend>
            <div className="chips">
              <button
                type="button"
                aria-pressed={drop === null}
                onClick={() => setDrop(null)}
              >
                now
              </button>
              <button
                type="button"
                aria-pressed={drop !== null}
                onClick={() => setDrop(drop ?? '10')}
              >
                when it gets cheaper
              </button>
            </div>
            {drop !== null && (
              <div className="target-inputs">
                <label>
                  buy after a fall of
                  <span className="chip-input">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="fall in percent before it buys"
                      aria-invalid={dropProblem !== null}
                      value={drop}
                      onChange={(event) => setDrop(event.target.value)}
                    />
                    <span aria-hidden="true">%</span>
                  </span>
                </label>
              </div>
            )}
            {dropProblem ? (
              <p className="error" role="alert">
                {dropProblem}
              </p>
            ) : (
              dropPct !== null && (
                <p className="fine">
                  buys at {formatPrice(quote.priceUsd * (1 - dropPct / 100))} or
                  lower, while autopilot is on.
                </p>
              )
            )}
          </fieldset>
        )}

        <fieldset>
          <legend>sell on its own at</legend>
          <TargetPicker
            start={{ takeProfitPct: 0, stopLossPct: 50 }}
            wholeOnly={mode === 'live'}
            onChange={setTargets}
          />
        </fieldset>

        <p className="fine">
          {mode === 'live'
            ? 'this is real money. your wallet opens, and nothing is bought until you approve it there. '
            : `this is pretend money at the real price. ${extraPct === null ? '' : `you pay ${extraPct}% more, because a buy lands late and moves the price itself. `}`}
          {!account.autopilot &&
            'autopilot is paused, so it only sells at your targets once you start it.'}
        </p>
        {mode === 'live' && (
          <RealQuote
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
            disabled={
              dead || buying || problem !== null || dropProblem !== null || !targets
            }
          >
            {buying
              ? mode === 'live'
                ? 'look at your wallet'
                : 'getting the price'
              : `${mode === 'live' ? 'buy with real money,' : dropPct === null ? 'buy' : 'place order for'} ${problem || amount === null ? '' : formatUsd(amount)}`}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

const orUnknown = (value: number | null) =>
  value === null ? 'unknown' : formatCompactUsd(value)

export default BuyDialog
