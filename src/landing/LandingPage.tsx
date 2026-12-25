import { useEffect } from 'react'
import TraderFace from '../components/TraderFace'
import Wordmark from '../components/Wordmark'
import { SAMPLE_TRADERS } from '../engine/sampleData'
import { update } from '../state/store'
import type { Mode } from '../types/koda'
import AgreeDemo from './AgreeDemo'
import LakeScene from './LakeScene'
import LiveDemo from './LiveDemo'
import RealTrades from './RealTrades'
import RulesDemo from './RulesDemo'
import TargetDemo from './TargetDemo'
import TradeStory from './TradeStory'

const PROMISE =
  'i cannot watch traders all day, so i built something that can. koda follows ones that you pick, copies all the moves that pass your rules, and tells you why it skipped the rest.'

const MODES: {
  mode: Mode
  title: string
  text: string
  facts: string[]
}[] = [
  {
    mode: 'practice',
    title: 'practice',
    text: 'learn how copying feels, with nothing on the line.',
    facts: ['five made-up traders', 'a made-up market', 'a new move every few seconds'],
  },
  {
    mode: 'live',
    title: 'live',
    text: 'follow a real solana wallet as it trades.',
    facts: [
      'any wallet address you paste',
      'real trades and real prices',
      'paper money first, and real trades only if you switch them on',
    ],
  },
]

const QUESTIONS = [
  {
    question: 'who made koda?',
    answer:
      'my name is alex, i am a student and solo developer who is learning crypto myself. this project is imperfect; this is fully open source and you can remix it for yourself, with attribution to me.',
  },
  {
    question: 'will koda ever trade with real money?',
    answer:
    'yes, however not anytime soon in the foreseeable future. i cannot set up trading wallets and a whole trading platform while i am still learning. for now, you can seamlessly click the jupiter link on each trade to make it yourself.'
  },
  {
    question: 'does koda trade with my real money?',
    answer:
      'only if you ask it to. live mode starts with paper money. if you connect your own wallet and set limits, koda can prepare real trades that follow it. your wallet opens each time, and nothing happens until you approve it there.',
  },
  {
    question: 'what does koda cost?',
    answer:
      'nothing. there are no fees, no paid plan and no sign-up, and all of the code is open source under the mit license. you only pay what solana and the exchanges charge for real trades.',
  },
  {
    question: 'can i copy people from fomo and pump.fun?',
    answer:
      'yes, if you have their solana wallet address. koda cannot look people up by username, and it only sees trades that happen on solana.',
  },
  {
    question: 'how much does each copy cost?',
    answer:
      'you decide, per trader: the same amount every time, a share of your money, or a share of what they spend with a cap on top.',
  },
  {
    question: 'what if i am too late?',
    answer:
      'koda compares the price now with the price they paid. if it already ran up more than you allow, it skips the trade.',
  },
  {
    question: 'does it copy sells too?',
    answer:
      'yes. for each trader you choose if koda sells when they sell or waits for you. a take profit or stop loss can sell earlier in both cases.',
  },
  {
    question: 'does it run when i close the page?',
    answer:
      'no. koda lives in your browser, so autopilot runs while the page is open. when you come back, it checks their last few trades for sells you missed and leaves old buys alone.',
  },
  {
    question: 'will copying a good trader make me money?',
    answer:
      'it can. when they win, you win a little less, because a copy lands a moment later. when they lose, so do you, so pick traders you believe in and let your rules and your stop loss do their job.',
  },
]

const openIn = (mode: Mode) => () => update((state) => ({ ...state, mode }))

function LandingPage() {
  // Section links also work when arriving from the app.
  useEffect(() => {
    const id = location.hash.slice(1)
    const target = /^[a-z-]+$/.test(id) ? document.getElementById(id) : null
    if (target) target.scrollIntoView()
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  return (
    <div className="landing">
      <header className="site-bar">
        <Wordmark href="#/" />
        <nav aria-label="site">
          <a href="#trades">real trades</a>
          <a href="#how">how it works</a>
          <a href="#rules">rules</a>
          <a href="#modes">practice and live</a>
          <a href="#questions">questions</a>
        </nav>
        <a className="button primary" href="#/app">
          open app
        </a>
      </header>

      <main>
        <section className="hero">
          <LakeScene />
          <div className="hero-text">
            <h1>
              <span>they trade.</span> <span>koda mirrors it.</span>
            </h1>
            <p>
              <strong>stop overthinking. start copying.</strong>{' '}
              pick the traders you like, and koda buys when they buy and sells
              when they sell, inside limits you set.
            </p>
            <a className="button primary large" href="#/app">
              start copying
            </a>
            <p className="hero-note">free, open source, no account needed.</p>
          </div>
        </section>

        <section className="promise">
          <p>
            {PROMISE.split(' ').map((word, index) => (
              <span key={index}>{word} </span>
            ))}
          </p>
        </section>

        <RealTrades />

        <TradeStory />

        <section className="band demo-band">
          <h2 className="rise">watch it work, right here.</h2>
          <p className="lead rise">
            the same autopilot as in the app, copying five made-up traders in a
            made-up market. this is one of its good runs.
          </p>
          <LiveDemo />
        </section>

        <section id="rules" className="band rules-band">
          <RulesDemo />
        </section>

        <AgreeDemo />

        <TargetDemo />

        <section className="band crew">
          <h2 className="rise">meet the practice crew.</h2>
          <ul>
            {SAMPLE_TRADERS.map((trader) => (
              <li key={trader.id} className="rise">
                <TraderFace id={trader.id} />
                <h3>
                  {trader.name}, the {trader.style}
                </h3>
                <p>{trader.description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="modes" className="band modes-band">
          <h2 className="rise">practice first. go live when you like.</h2>
          <div className="mode-cards">
            {MODES.map(({ mode, title, text, facts }) => (
              <article key={mode} className={`mode-card ${mode} rise`}>
                <h3>{title}</h3>
                <p>{text}</p>
                <ul>
                  {facts.map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
                <a
                  className={mode === 'live' ? 'button primary' : 'button'}
                  href="#/app"
                  onClick={openIn(mode)}
                >
                  open {mode} mode
                </a>
              </article>
            ))}
          </div>
        </section>

        <section id="questions" className="band questions">
          <h2>good questions.</h2>
          <div>
            {QUESTIONS.map((item) => (
              <details key={item.question} name="questions">
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="closing">
          <p className="closing-word" aria-hidden="true">
            <span>koda</span>
            <span>koda</span>
          </p>
          <h2>stop overthinking. start copying.</h2>
          <a className="button primary large" href="#/app">
            open the app
          </a>
        </section>
      </main>

      <footer className="site-footer">
        <Wordmark href="#/" />
        <p>
          not financial advice, and trades can lose money. koda.gg is not
          connected to fomo, pump.fun or jupiter.
        </p>
        <a
          href="https://github.com/alzhencs225/koda"
          target="_blank"
          rel="noopener noreferrer"
        >
          source code
        </a>
      </footer>
    </div>
  )
}

export default LandingPage
