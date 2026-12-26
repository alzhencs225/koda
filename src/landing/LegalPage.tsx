import { useLayoutEffect } from 'react'
import type { ReactNode } from 'react'
import Wordmark from '../components/Wordmark'
import SiteFooter from './SiteFooter'
import { LICENSE_URL, NOTICE_URL } from '../utils/credit'
import { useTitle } from '../utils/useTitle'

// Written in plain words by the maker of koda, not by a lawyer. Change the date
// below together with the text.

const CHANGED_ON = 'december 25, 2026'

const ISSUES = (
  <a
    href="https://github.com/alzhencs225/koda/issues"
    target="_blank"
    rel="noopener noreferrer"
  >
    open an issue on github
  </a>
)

interface Part {
  title: string
  text: ReactNode
}

/** Everyone koda talks to, and why. Keep it in step with src/live. */
const SERVICES = [
  {
    name: 'github pages',
    when: 'when you open the website',
    what: 'which files your browser loads',
  },
  {
    name: 'a solana connection',
    when: 'in the app, when you look at a coin or a wallet, or copy someone',
    what: 'the wallet addresses, coins and transactions koda reads. it is publicnode, unless you set your own in settings',
  },
  {
    name: 'dexscreener',
    when: 'in the app, for prices, markets and searches',
    what: 'the coins you hold or watch, and what you search for',
  },
  {
    name: 'jupiter',
    when: 'for the coin lists, and for real trades',
    what: 'for a real trade: your wallet address, the coin and the amount',
  },
  {
    name: 'geckoterminal',
    when: 'when you open a chart, or look for traders',
    what: 'the coins that you look at',
  },
]

const PRIVACY: Part[] = [
  {
    title: 'the short version',
    text: 'koda has no server, no cookies, no tracking and no ads. what you do in koda is saved in your own browser, and nobody at koda can see it.',
  },
  {
    title: 'what is saved, and where',
    text: 'the traders you copy, your rules, your trades, your notes, the coins you watch and your settings. it is encrypted and stays in this browser. if you make a koda account, your username is saved inside that encrypted data, and your 12 words are not saved at all. koda never asks for your name, email or birthday.',
  },
  {
    title: 'cookies',
    text: 'none, so there is no cookie banner. koda uses your browser storage only for what it needs to work.',
  },
  {
    title: 'who else sees something',
    text: (
      <>
        your browser asks these services directly. each of them can see your
        internet address, and has its own privacy policy.
        <ul>
          {SERVICES.map(({ name, when, what }) => (
            <li key={name}>
              <strong>{name}</strong>, {when}. it sees {what}.
            </li>
          ))}
        </ul>
        links to solscan, dexscreener and jupiter open their websites. if you run
        the koda bot, your alerts go through discord or telegram.
      </>
    ),
  },
  {
    title: 'solana is public',
    text: 'anyone can look up a wallet address and every trade it made. koda cannot change or delete anything on solana.',
  },
  {
    title: 'see it, move it, delete it',
    text: 'settings has a backup file with your data, a button to start over, and a button that erases everything koda saved in this browser. there is no copy anywhere else, except files you saved yourself.',
  },
  {
    title: 'questions',
    text: (
      <>
        {ISSUES}. it is public, so leave out wallet addresses and anything
        private.
      </>
    ),
  },
]

const TERMS: Part[] = [
  {
    title: 'what koda is',
    text: 'free, open source software that runs in your browser. it is a student project, not a company, a broker, a bank or an exchange. it never holds your money, your coins or your keys.',
  },
  {
    title: 'not advice',
    text: 'koda shows facts and follows the settings you pick. nothing in it tells you what to do with your money, and nobody checked if a coin or a trader fits you. past results do not predict new ones.',
  },
  {
    title: 'practice is pretend',
    text: 'practice money has no value and cannot be paid out. results in practice can be better than real ones, because network fees and some price moves are left out.',
  },
  {
    title: 'real trades are yours',
    text: 'in live mode you approve every trade in your own wallet. a trade on solana cannot be undone, and you can lose everything you put in. only use money you can afford to lose.',
  },
  {
    title: 'who may use live mode',
    text: 'adults, or someone whose parent or guardian is doing it with them. trading coins is limited or forbidden in some places, and taxes may apply. check the rules where you live.',
  },
  {
    title: 'costs and refunds',
    text: 'koda costs nothing, so there is nothing to refund. solana and the exchanges charge their own fees on real trades, and koda gets no part of them.',
  },
  {
    title: 'no guarantee',
    text: 'koda comes as it is, without any warranty. it can have mistakes, be late, or stop working when one of the services it uses does. as far as the law allows, the people who made it are not responsible for losses.',
  },
  {
    title: 'the code',
    text: (
      <>
        koda is made by alzhencs225. you may use, change and share it for free
        under the{' '}
        <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer">
          agpl license, version 3
        </a>
        . if you publish your own version, or run it for others, two things are
        required: a visible credit to alzhencs225 with a link to the original,
        and your code under the same license. the{' '}
        <a href={NOTICE_URL} target="_blank" rel="noopener noreferrer">
          notice file
        </a>{' '}
        has the exact words. other names belong to their owners, and koda is not connected to them.
        something wrong here? {ISSUES}.
      </>
    ),
  },
]

export type LegalKind = 'privacy' | 'terms'

const PAGES: Record<LegalKind, { title: string; parts: Part[] }> = {
  privacy: { title: 'privacy', parts: PRIVACY },
  terms: { title: 'terms', parts: TERMS },
}

function LegalPage({ kind }: { kind: LegalKind }) {
  const { title, parts } = PAGES[kind]
  useTitle(`${title} | koda.gg`)
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [kind])

  return (
    <div className="landing">
      <header className="site-bar">
        <Wordmark href="#/" />
        <a className="button primary" href="#/app">
          open app
        </a>
      </header>
      <main className="legal">
        <h1>{title}</h1>
        <p className="fine">
          last changed on {CHANGED_ON}. written in plain words by the maker of
          koda, not by a lawyer.
        </p>
        {parts.map((part) => (
          <section key={part.title}>
            <h2>{part.title}</h2>
            <div>{part.text}</div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  )
}

export default LegalPage
