import { useEffect, useState } from 'react'
import { checkCoinRules } from '../engine/rules'
import { scanCoins, SCANS } from '../live/scan'
import type { ScanId, ScannedCoin } from '../live/scan'
import type { Account, Mode } from '../types/koda'
import {
  formatCompactUsd,
  formatPrice,
  formatSignedPercent,
  formatSpan,
  toneOf,
} from '../utils/format'
import BuyDialog from './BuyDialog'

const REFRESH_MS = 60_000
const RETRY_MS = 15_000
const SHORT_LIST = 15

interface Found {
  scan: ScanId
  coins: ScannedCoin[]
  at: string
}

/** Real coins that are moving on Solana right now. */
function LiveScan({ mode, account }: { mode: Mode; account: Account }) {
  const [scan, setScan] = useState<ScanId>('gainers')
  const [found, setFound] = useState<Found | null>(null)
  const [failed, setFailed] = useState(false)
  const [onlyPassing, setOnlyPassing] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [picked, setPicked] = useState<ScannedCoin | null>(null)

  useEffect(() => {
    let gone = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      let wait = REFRESH_MS
      try {
        // Rest while nobody is looking.
        if (!document.hidden) {
          const coins = await scanCoins(scan)
          if (gone) return
          setFound({ scan, coins, at: new Date().toISOString() })
          setFailed(false)
        }
      } catch {
        if (gone) return
        setFailed(true)
        wait = RETRY_MS
      }
      timer = setTimeout(load, wait)
    }
    void load()
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [scan])

  const current = found?.scan === scan ? found : null
  const passes = ({ quote }: ScannedCoin) =>
    checkCoinRules(
      { ...quote, traderBuyUsd: Infinity, chasePct: 0 },
      account.rules,
    ).length === 0
  const coins = (current?.coins ?? []).filter(
    (coin) => !onlyPassing || passes(coin),
  )

  return (
    <section className="scan">
      <div className="section-head">
        <h2>on solana right now</h2>
        <div className="chips small" role="group" aria-label="which coins">
          {SCANS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={scan === id}
              onClick={() => setScan(id)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={onlyPassing}
            onClick={() => setOnlyPassing(!onlyPassing)}
          >
            passes my rules
          </button>
        </div>
      </div>

      {coins.length === 0 ? (
        <p className="empty" role="status">
          {current
            ? 'nothing to show here right now.'
            : failed
              ? 'the free scanner is busy. it tries again in a few seconds.'
              : 'scanning solana.'}
        </p>
      ) : (
        <div className="scan-scroll" tabIndex={0} role="region" aria-label="coins">
          <table>
            <thead>
              <tr>
                <th scope="col">coin</th>
                <th scope="col">price</th>
                <th scope="col">1 hour</th>
                <th scope="col">24 hours</th>
                <th scope="col">traded today</th>
                <th scope="col">liquidity</th>
                <th scope="col">buys / sells</th>
                <th scope="col">
                  <span className="hidden-text">open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(showAll ? coins : coins.slice(0, SHORT_LIST)).map((coin) => (
                <tr key={coin.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="link"
                      onClick={() => setPicked(coin)}
                    >
                      {coin.quote.symbol}
                    </button>
                    <span>
                      {coin.launchedAt && current
                        ? `${formatSpan(coin.launchedAt, current.at)} old`
                        : coin.name}
                    </span>
                  </th>
                  <td>{formatPrice(coin.quote.priceUsd)}</td>
                  <Change value={coin.change1h} />
                  <Change value={coin.change24h} />
                  <td>{formatCompactUsd(coin.volume24hUsd)}</td>
                  <td>
                    {coin.quote.liquidityUsd === null
                      ? 'unknown'
                      : formatCompactUsd(coin.quote.liquidityUsd)}
                  </td>
                  <td>
                    <span className="gain">{coin.buys1h}</span> /{' '}
                    <span className="loss">{coin.sells1h}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="small-button"
                      aria-label={`open ${coin.quote.symbol}`}
                      onClick={() => setPicked(coin)}
                    >
                      open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {coins.length > SHORT_LIST && (
        <button
          type="button"
          className="small-button show-more"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? 'show fewer' : `show all ${coins.length}`}
        </button>
      )}
      <p className="fine">
        coins and prices from jupiter, refreshed every minute. a place on this
        list says nothing about how good a coin is.{' '}
        {scan === 'gainers' &&
          'fomo has no public list, so this covers all of solana. '}
        {failed && current && 'the last refresh did not work.'}
      </p>

      {picked && (
        <BuyDialog
          mode={mode}
          account={account}
          coin={picked}
          onClose={() => setPicked(null)}
        />
      )}
    </section>
  )
}

function Change({ value }: { value: number | null }) {
  if (value === null) return <td>new</td>
  return <td className={toneOf(value)}>{formatSignedPercent(value)}</td>
}

export default LiveScan
