import type { CSSProperties } from 'react'

/** A made-up coin. It costs 1.8 times as much at the sell as at the buy. */
const PRICES = [
  0.4, 0.43, 0.41, 0.38, 0.42, 0.45, 0.43, 0.47, 0.46, 0.44, 0.48, 0.5, 0.53,
  0.51, 0.56, 0.6, 0.57, 0.55, 0.61, 0.66, 0.64, 0.69, 0.73, 0.7, 0.67, 0.72,
  0.78, 0.76, 0.82, 0.8, 0.86, 0.9, 0.87, 0.83, 0.85, 0.79, 0.76, 0.78, 0.73,
  0.7, 0.72, 0.68, 0.66, 0.69,
]
const BUY = 11
const SELL = 31

/** A copy lands a moment later than the trade it follows. */
const SIDES = [
  { side: 'theirs', from: BUY, to: SELL, buy: 'they buy $400', sell: 'they sell $720' },
  { side: 'yours', from: BUY + 1, to: SELL + 1, buy: 'you buy $50', sell: 'you sell $88.20' },
]

/** Where a label points: how far along, and how far from the middle line. */
const at = (index: number) =>
  ({
    '--x': `${((index + 0.5) / PRICES.length) * 100}%`,
    '--y': `${PRICES[index] * 100}%`,
  }) as CSSProperties

/** One trade above the line, and your copy of it below. */
function MirrorScene() {
  return (
    <div className="mirror" aria-hidden="true">
      {SIDES.map(({ side, from, to, buy, sell }) => (
        <div key={side} className={side}>
          <div className="mirror-bars">
            {PRICES.map((price, index) => (
              <i
                key={index}
                className={index >= from && index <= to ? 'in-trade' : undefined}
                style={{
                  height: `${price * 100}%`,
                  animationDelay: `${index * 18}ms`,
                }}
              />
            ))}
            <span className="mirror-buy" style={at(from)}>
              {buy}
            </span>
            <span style={at(to)}>{sell}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

export default MirrorScene
