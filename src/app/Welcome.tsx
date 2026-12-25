import { vaultMode } from '../state/vault'
import type { Account, Mode } from '../types/koda'
import LiveScan from './LiveScan'
import TraderFinder from './TraderFinder'
import TraderPicker from './TraderPicker'

const TEXT = {
  practice: {
    title: 'the real market. pretend money.',
    body: 'you get a pretend $1,000 to trade real solana coins at real prices. pick a coin below, or paste the address of a wallet to copy. nothing you do here costs money.',
  },
  live: {
    title: 'who do you want to copy?',
    body: 'paste the address of a solana wallet. no wallet in mind? pick a coin below and see who is buying it. then start autopilot, and approve each trade in your own wallet.',
  },
}

/** The first thing people see in each mode. */
function Welcome({ mode, account }: { mode: Mode; account: Account }) {
  return (
    <>
      <div className="page-head">
        <h1>{TEXT[mode].title}</h1>
        <p>{TEXT[mode].body}</p>
      </div>
      <div className="split ways">
        <section>
          <h2>copy a wallet</h2>
          <TraderPicker mode={mode} follows={[]} startsAutopilot />
        </section>
        <TraderFinder mode={mode} follows={[]} startsAutopilot />
      </div>
      <LiveScan mode={mode} account={account} />
      {mode === 'practice' && vaultMode() === 'device' && (
        <p className="fine">
          want to lock your trades? <a href="#/app/settings">make a koda account</a>{' '}
          with a username and 12 words. you do not need one.
        </p>
      )}
    </>
  )
}

export default Welcome
