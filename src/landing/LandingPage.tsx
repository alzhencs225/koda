import { useEffect } from 'react'
import Wordmark from '../components/Wordmark'
import { update } from '../state/store'
import type { Mode } from '../types/koda'
import AgreeDemo from './AgreeDemo'
import LiveDemo from './LiveDemo'
import MirrorScene from './MirrorScene'
import OpenSource from './OpenSource'
import RealTrades from './RealTrades'
import RulesDemo from './RulesDemo'
import SafetyPromise from './SafetyPromise'
import SiteFooter from './SiteFooter'
import TargetDemo from './TargetDemo'
import { MAKER } from '../utils/credit'
import { useTitle } from '../utils/useTitle'

const WHY =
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
      'pick coins yourself, or copy any wallet',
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
      'my name is alex, i am a student and solo developer who is learning crypto myself. this project is imperfect; this is fully open source and you can remix it for yourself, with attribution to me. on github i am alzhencs225.',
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
      'nothing. there are no fees and no paid plan, and all of the code is open source under the agpl license. you only pay what solana and the exchanges charge for real trades.',
  },
  {
    question: 'can i make my own version of koda?',
    answer:
      'yes, and it is free. change what you want and use it. if you publish it or run it for others, keep a visible credit to alzhencs225 with a link to the original, and share your code under the same license.',
  },
  {
    question: 'how much can i change without code?',
    answer:
      'a lot. every rule and limit, the hours koda may buy in, how many buys a day from each trader, when to sell, how much pretend money you start with, and how the app looks and sounds. you can save sets of rules and send them to friends as a code. the code holds no wallets or trades, and koda shows every rule before you use it.',
  },
  {
    question: 'can i copy people from fomo and pump.fun?',
    answer:
      'yes, if you have their solana wallet address. koda cannot look people up by username, and it only sees trades that happen on solana.',
  },
  {
    question: 'how do i find someone to copy?',
    answer:
      'press "look for traders" in the app. koda finds wallets that took money out of today\'s biggest risers, reads their past trades, and works out what copying them would have done. it points out results that hang on one coin, and trades that are too fast to copy. the past does not say what comes next.',
  },
  {
    question: 'would a stop loss have helped?',
    answer:
      'you can test it before you copy someone. koda gets the old prices and plays their newest trades again with a stop loss, a take profit or your own numbers. it does the same with your own trades. it also shows what the coins did that your rules skipped. a few old trades are often luck, and koda says so.',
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
      'yes. for each trader you choose if koda sells when they sell or waits for you. a take profit, a stop loss, a trailing stop, a time limit or a guard for gains can sell earlier in both cases. in practice, if they sell half, you sell half. real trades are always sold whole.',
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
    question: 'will copying someone make me money?',
    answer:
      'nobody can promise that. when they win, you win a little less, because a copy lands a moment later. when they lose, so do you. that is why practice comes first.',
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
    mofo: 'no practice mode on the pages checked',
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
    koda: 'a free bot on your computer tells you within seconds, with a link that opens the coin. it trades pretend money by itself',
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
  useTitle('koda.gg | copy traders, keep your rules')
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
          <a href="#how">how it works</a>
          <a href="#rules">rules</a>
          <a href="#trades">real trades</a>
          <a href="#safety">security</a>
          <a href="#open">open source</a>
          <a href="#questions">questions</a>
        </nav>
        <a className="button primary" href="#/app">
          open app
        </a>
      </header>

      <main>
        <section className="hero">
          <MirrorScene />
          <div className="hero-text">
            <h1>
              <span>they trade.</span> <span>koda mirrors it.</span>
            </h1>
            <p>
              pick a solana wallet to follow. when it trades, koda makes the same
              trade for you, inside limits you set, and tells you why it skipped
              one.
            </p>
            <a
              className="button solid large"
              href="#/app"
              onClick={openIn('practice')}
            >
              try it with a pretend $1,000
            </a>
            <p className="hero-note">
              free and open source, made by {MAKER}. no fees, no account needed.
              the chart is an example.
            </p>
          </div>
        </section>

        <section id="how" className="band">
          <div className="band-head">
            <h2>the autopilot, running here</h2>
            <p className="lead">{WHY}</p>
          </div>
          <LiveDemo />
          <p className="fine under">
            the same code as in the app, copying five made-up traders in a
            made-up market. koda played 40 runs and shows you one of the good
            ones.
          </p>
        </section>

        <section id="rules" className="band rules-band">
          <RulesDemo />
        </section>

        <div className="band pair">
          <AgreeDemo />
          <TargetDemo />
        </div>

        <RealTrades />

        <SafetyPromise />

        <OpenSource />

        <section id="compare" className="band">
          <div className="band-head">
            <h2>koda and mofo.gg</h2>
            <p className="lead">
              both copy traders. mofo trades for you while you are away, from a
              wallet it makes. koda asks you each time, and never holds your
              keys.
            </p>
          </div>
          <div className="compare-table" tabIndex={0} role="region" aria-label="koda and mofo.gg compared">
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
          <p className="fine under">
            from mofo's own public docs on {COMPARED_ON}. it may have changed.
            koda is not connected to mofo.gg.
          </p>
        </section>

        <section id="questions" className="band questions">
          <h2>questions</h2>
          <div>
            {QUESTIONS.map((item) => (
              <details key={item.question} name="questions">
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="modes" className="mode-halves" aria-label="practice and live">
          {MODES.map(({ mode, title, text, facts }) => (
            <article key={mode} className={mode}>
              <h2>{title}</h2>
              <p>{text}</p>
              <ul>
                {facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
              <a
                className={mode === 'practice' ? 'button solid large' : 'button large'}
                href="#/app"
                onClick={openIn(mode)}
              >
                open {mode} mode
              </a>
            </article>
          ))}
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}

export default LandingPage
