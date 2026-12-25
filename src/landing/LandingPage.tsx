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
import SafetyPromise from './SafetyPromise'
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
    text: 'trade the real solana market with a pretend $1,000.',
    facts: [
      'real coins and real prices',
      'buy coins yourself, or copy any wallet',
      'no wallet and no sol needed',
    ],
  },
  {
    mode: 'live',
    title: 'live',
    text: 'the same thing, with your own sol.',
    facts: [
      'link your own solana wallet',
      'koda prepares each trade, and you approve it',
      'your limits per trade and per day',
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
    question: 'does koda trade with real money?',
    answer:
      'only in live mode, and only after you link your own solana wallet and set limits. koda prepares each trade, your wallet opens, and nothing happens until you approve it there.',
  },
  {
    question: 'do i need an account?',
    answer:
      'no. if you want one, pick a username and koda gives you 12 words to sign in with, no email needed. it locks everything koda saves in your browser. there is no koda server, so you move the account to another computer with a file. the 12 words are not a wallet, and koda never asks for the seed phrase of yours.',
  },
  {
    question: 'what does koda cost?',
    answer:
      'nothing. there are no fees and no paid plan, and all of the code is open source under the mit license. you only pay what solana and the exchanges charge for real trades.',
  },
  {
    question: 'can i copy people from fomo and pump.fun?',
    answer:
      'yes, if you have their solana wallet address. koda cannot look people up by username, and it only sees trades that happen on solana.',
  },
  {
    question: 'how do i find someone to copy?',
    answer:
      'press "look for traders" in the app. koda finds wallets that take money out of today\'s top gainers, reads their past trades, and works out what copying them would have made you. it also warns you about lucky wins and trades that are too fast to copy. the past does not say what comes next.',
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
      'yes. for each trader you choose if koda sells when they sell or waits for you. a take profit, a stop loss, a trailing stop or a time limit can sell earlier in both cases. in practice, if they sell half, you sell half. real trades are always sold whole.',
  },
  {
    question: 'does it run when i close the page?',
    answer:
      'the website does not. when you come back, it checks their last few trades for sells you missed and leaves old buys alone. the free koda bot does run without the page, on your own computer. it trades pretend money and tells you on discord or telegram.',
  },
  {
    question: 'can i use it from my phone?',
    answer:
      'yes, the website works on a phone. and if you run the bot on your computer, you can write to it in telegram: buy, sell, copy a wallet or ask for a report. that part is pretend money only.',
  },
  {
    question: 'will copying a good trader make me money?',
    answer:
      'it can. when they win, you win a little less, because a copy lands a moment later. when they lose, so do you, so pick traders you believe in and let your rules and your stop loss do their job.',
  },
]

/** From the public docs of mofo.gg, read on this day. */
const COMPARED_ON = 'december 24, 2026'
const COMPARISON = [
  {
    what: 'who has the keys',
    koda: 'only your own wallet',
    mofo: 'a wallet the bot makes for you. you can export the key',
  },
  {
    what: 'real trades',
    koda: 'you approve each one, with the page open',
    mofo: 'made for you, also while you sleep',
  },
  {
    what: 'practice',
    koda: 'the real market with a pretend $1,000',
    mofo: 'no practice mode on the pages i read',
  },
  {
    what: 'when a coin cannot be checked',
    koda: 'skips it',
    mofo: 'goes ahead with the buy',
  },
  {
    what: 'finding people',
    koda: 'by wallet address, with a report of their past and your own leaderboard',
    mofo: 'by username or address, with leaderboards',
  },
  {
    what: 'while the page is closed',
    koda: 'a free bot on your computer tells you within seconds, with a link to buy. it trades pretend money by itself',
    mofo: 'its telegram bot trades for you',
  },
  {
    what: 'limit orders',
    koda: 'in practice',
    mofo: 'with real money',
  },
  {
    what: 'chains',
    koda: 'solana',
    mofo: 'solana, bsc, robinhood chain and arc',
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
          <a href="#safety">safety</a>
          <a href="#trades">real trades</a>
          <a href="#how">how it works</a>
          <a href="#rules">rules</a>
          <a href="#modes">practice and live</a>
          <a href="#questions">questions</a>
        </nav>
        <a className="button primary" href="#/app">
          open app
        </a>
        <span className="scroll-bar" aria-hidden="true" />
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
            <p className="hero-note">
              free, open source, no account needed.{' '}
              <a href="#safety">your keys never leave your wallet.</a>
            </p>
          </div>
        </section>

        <section className="promise">
          <p>
            {PROMISE.split(' ').map((word, index) => (
              <span key={index}>{word} </span>
            ))}
          </p>
        </section>

        <SafetyPromise />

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
          <h2 className="rise">meet the demo crew.</h2>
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

        <section id="compare" className="band compare">
          <h2 className="rise">koda or mofo.gg?</h2>
          <p className="lead rise">
            both copy traders. koda is the careful one: free, open source, and
            it never holds your keys. mofo buys for you while you are away. koda tells you, and you decide.
          </p>
          <div className="compare-table rise" tabIndex={0} role="region" aria-label="koda and mofo.gg compared">
            <table>
              <thead>
                <tr>
                  <td />
                  <th scope="col">koda</th>
                  <th scope="col">mofo.gg</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map(({ what, koda, mofo }) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    <td>{koda}</td>
                    <td>{mofo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fine">
            from mofo's own public docs on {COMPARED_ON}. it may have changed.
            koda is not connected to mofo.gg.
          </p>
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
