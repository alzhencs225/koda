import type { Account, Mode } from '../types/koda'
import LiveScan from './LiveScan'
import TraderPicker from './TraderPicker'

const TEXT = {
  practice: {
    title: 'who do you want to copy?',
    body: 'pick one to start. you choose how much to spend and when to sell, then autopilot takes over. you start with $1,000.',
  },
  live: {
    title: 'copy a real wallet, live.',
    body: 'koda watches the wallet on solana and mirrors its trades at real prices. you start with $1,000 of paper money. no wallet in mind? pick a coin below and see who is buying it.',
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
      <section>
        <TraderPicker mode={mode} follows={[]} startsAutopilot />
      </section>
      {mode === 'live' && <LiveScan account={account} />}
    </>
  )
}

export default Welcome
