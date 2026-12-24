import type { Mode } from '../types/koda'
import TraderPicker from './TraderPicker'

const TEXT = {
  practice: {
    title: 'who do you want to copy?',
    body: 'pick one to start. you choose how much to spend and when to sell, then autopilot takes over. you get $1,000 of practice cash.',
  },
  live: {
    title: 'copy a real wallet, live.',
    body: 'koda watches the wallet on solana and mirrors its trades at real prices. your balance is a pretend $1,000, so nothing you own is at risk. liked a trade? open it on jupiter and make it yourself.',
  },
}

/** The first thing people see in each mode. */
function Welcome({ mode }: { mode: Mode }) {
  return (
    <>
      <div className="page-head">
        <h1>{TEXT[mode].title}</h1>
        <p>{TEXT[mode].body}</p>
      </div>
      <section>
        <TraderPicker mode={mode} follows={[]} startsAutopilot />
      </section>
    </>
  )
}

export default Welcome
