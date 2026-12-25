import { useState } from 'react'
import Dialog from '../components/Dialog'
import PriceChart from '../components/PriceChart'
import type { PriceLine } from '../components/PriceChart'
import TargetPicker from '../components/TargetPicker'
import {
  COPY_GAP,
  MAX_NOTE,
  resultOf,
  saleValue,
  setNote,
  setTargets,
  targetsOf,
} from '../engine/account'
import { updateAccount } from '../state/store'
import type { Account, Position, Targets } from '../types/koda'
import {
  formatPrice,
  formatSignedPercent,
  formatSignedUsd,
  formatTime,
  formatUsd,
  toneOf,
} from '../utils/format'
import { describeTargets } from './describeTargets'
import LiveChart from './LiveChart'
import { NO_PRICE, sellNow } from './sellNow'
import { saveTradePicture } from './tradePicture'

interface TradeDialogProps {
  account: Account
  position: Position
  onClose: () => void
}

const SHARES = [0.25, 0.5, 1]

/** The market price where a target sells, with the copy gap counted in. */
const priceAt = (entry: number, percent: number) =>
  (entry * (1 + percent / 100)) / (1 - COPY_GAP)

/** Everything about one trade: its chart, its targets and selling it. */
function TradeDialog({ account, position, onClose }: TradeDialogProps) {
  const [targets, setDraft] = useState<Targets | null>(() =>
    targetsOf(account, position),
  )
  const [selling, setSelling] = useState(false)
  const [note, setNoteText] = useState(position.note ?? '')
  const [error, setError] = useState<string | null>(null)

  const { symbol, sizeUsd, entryPriceUsd } = position
  const coin = account.coins[position.coinId]
  const finished = resultOf(position)
  const worth =
    finished === null ? saleValue(account, position) : sizeUsd + finished
  const change = worth - sizeUsd
  const saved = targetsOf(account, position)
  const changed =
    targets !== null &&
    describeTargets(targets) !== describeTargets(saved)

  const lines: PriceLine[] = [
    { kind: 'entry', label: 'you paid', priceUsd: entryPriceUsd },
  ]
  if (targets && targets.takeProfitPct > 0) {
    lines.push({
      kind: 'profit',
      label: `sell at +${targets.takeProfitPct}%`,
      priceUsd: priceAt(entryPriceUsd, targets.takeProfitPct),
    })
  }
  if (targets && targets.stopLossPct > 0) {
    lines.push({
      kind: 'stop',
      label: `sell at -${targets.stopLossPct}%`,
      priceUsd: priceAt(entryPriceUsd, -targets.stopLossPct),
    })
  }

  const high = position.highPriceUsd
  if (targets?.trailPct && high) {
    lines.push({
      kind: 'stop',
      label: `sell ${targets.trailPct}% off the top`,
      priceUsd: high * (1 - targets.trailPct / 100),
    })
  }

  async function handleSell(share: number) {
    setSelling(true)
    setError(null)
    try {
      await sellNow([position], share)
      if (share === 1) onClose()
    } catch {
      setError(NO_PRICE)
    }
    setSelling(false)
  }

  return (
    <Dialog title={symbol} onClose={onClose}>
      <div className="ticket">
        <p className={`ticket-result ${toneOf(change) ?? ''}`}>
          {formatSignedUsd(change)}{' '}
          <span>{formatSignedPercent((change / sizeUsd) * 100)}</span>
        </p>
        <LiveChart
          mint={position.coinId}
          lines={lines}
          label={`${symbol} price`}
          fallback={
            coin && coin.trail.length > 1 ? (
              <PriceChart
                prices={coin.trail}
                lines={lines}
                label={`${symbol} price`}
              />
            ) : undefined
          }
        />
        <dl className="facts">
          <div>
            <dt>{finished === null ? 'sells for' : 'sold for'}</dt>
            <dd>{formatUsd(worth)}</dd>
          </div>
          <div>
            <dt>you spent</dt>
            <dd>{formatUsd(sizeUsd)}</dd>
          </div>
          <div>
            <dt>price you paid</dt>
            <dd>{formatPrice(entryPriceUsd)}</dd>
          </div>
          <div>
            <dt>{finished === null ? 'price now' : 'price you got'}</dt>
            <dd>
              {formatPrice(
                position.exitPriceUsd ?? coin?.priceUsd ?? entryPriceUsd,
              )}
            </dd>
          </div>
        </dl>
        <p className="fine">
          bought {formatTime(position.openedAt)}
          {position.traderName === 'you' ? '' : ` with ${position.traderName}`}.
          {finished === null &&
            ` the ${COPY_GAP * 100}% selling cost is already counted.`}
        </p>

        {finished !== null ? (
          <p className="plan">this trade is closed.</p>
        ) : (
          <>
            <fieldset>
              <legend>sell on its own at</legend>
              <TargetPicker start={saved} onChange={setDraft} />
              {changed && (
                <button
                  type="button"
                  className="primary"
                  onClick={() =>
                    updateAccount('practice', (current) =>
                      setTargets(current, position.id, targets),
                    )
                  }
                >
                  save targets for this trade
                </button>
              )}
              {!account.autopilot && (
                <p className="fine">
                  autopilot is paused, so targets wait until you start it.
                </p>
              )}
            </fieldset>
            <fieldset disabled={selling}>
              <legend>sell now</legend>
              <div className="sell-row">
                {SHARES.map((share) => (
                  <button
                    key={share}
                    type="button"
                    onClick={() => handleSell(share)}
                  >
                    {share === 1 ? 'all' : `${share * 100}%`}
                    <span>{formatUsd(worth * share)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        <form
          className="note-form"
          onSubmit={(event) => {
            event.preventDefault()
            updateAccount('practice', (current) =>
              setNote(current, position.id, note),
            )
          }}
        >
          <label htmlFor="trade-note">your note</label>
          <textarea
            id="trade-note"
            rows={2}
            maxLength={MAX_NOTE}
            placeholder="why this trade, or what you learned"
            value={note}
            onChange={(event) => setNoteText(event.target.value)}
          />
          {note.trim() !== (position.note ?? '') && (
            <button type="submit" className="small-button">
              save note
            </button>
          )}
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            onClick={() =>
              saveTradePicture(position, account).catch(() =>
                setError('this browser could not make the picture.'),
              )
            }
          >
            save a picture
          </button>
          <button type="button" onClick={onClose}>
            done
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export default TradeDialog
