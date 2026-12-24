import { useRef } from 'react'
import TraderFace from '../components/TraderFace'
import { useScrollProgress } from '../utils/motion'

const STEPS = [
  {
    title: 'otis buys biscuit.',
    text: 'koda spots the trade while you do something else.',
  },
  {
    title: 'koda checks your rules.',
    text: 'enough liquidity? big enough buy? still close to the price otis paid? one no and it gets skipped.',
  },
  {
    title: 'you buy it too.',
    text: 'your amount, not theirs. otis spent $400 and you spend the $50 you picked.',
  },
  {
    title: 'otis sells. so do you.',
    text: 'otis gets 20% and you get 17.6%, because a copy always lands a little late. a losing trade works the same way.',
  },
]

const CHECKS = ['liquidity is $85k', 'they spent $400', 'price is up only 2%']

const LINE =
  'M0 150 40 142 80 156 130 128 180 136 240 98 290 112 350 66 400 84 460 48 520 62 600 30'

/** One example trade that plays forward and backward as you scroll. */
function TradeStory() {
  const ref = useRef<HTMLElement>(null)
  const step = useScrollProgress(ref, STEPS.length)

  return (
    <section
      ref={ref}
      id="how"
      className="story"
      aria-label="how a copy works"
      data-step={step}
    >
      <div className="story-stage">
        <ol className="story-steps">
          {STEPS.map(({ title, text }, index) => (
            <li key={title} className={index === step ? 'current' : undefined}>
              <h2>{title}</h2>
              <p>{text}</p>
            </li>
          ))}
        </ol>

        <div className="story-scene" aria-hidden="true">
          <div className="story-side">
            <p>
              <TraderFace id="sample-otis" />
              otis
              <span className="story-tag from-0">bought $400</span>
              <span className="story-tag from-3">sold, +20%</span>
            </p>
            <svg viewBox="0 0 600 170" preserveAspectRatio="none">
              <path d={LINE} pathLength="1" />
            </svg>
          </div>
          <div className="story-side yours">
            <svg viewBox="0 0 600 170" preserveAspectRatio="none">
              <path d={LINE} pathLength="1" />
            </svg>
            <p>
              <span className="you-dot" />
              you
              <span className="story-tag from-2">bought $50</span>
              <span className="story-tag from-3">sold, +17.6%</span>
            </p>
          </div>
          <ul className="story-checks">
            {CHECKS.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

export default TradeStory
