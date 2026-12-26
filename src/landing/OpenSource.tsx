import { MAKER, MAKER_URL, NOTICE_URL, REPO_URL } from '../utils/credit'

const OUTSIDE = { target: '_blank', rel: 'noopener noreferrer' }

const POINTS = [
  {
    title: 'free means free',
    text: 'no fee on a trade, no paid plan, no sign-up. solana and the exchanges charge their own costs on real trades, and koda gets none of it.',
  },
  {
    title: 'yours to set',
    text: 'limits per coin, per trader, per day and per hour of the day. a selling plan for each trader. colors, text size, movement and sound. save your own sets of rules, and send them to a friend as a code.',
  },
  {
    title: 'yours to change',
    text: 'all of the code is public. fix something, add something, or run your own version for yourself or for everyone.',
  },
  {
    title: 'with credit',
    text: `a version you publish keeps a visible credit to ${MAKER} with a link here, and shares its code the same way. that is part of the license.`,
  },
]

/** Free, open, and what you may do with the code. */
function OpenSource() {
  return (
    <section id="open" className="band safety">
      <div>
        <h2>free, open source, and made to be changed</h2>
        <p className="safety-limits">
          made by{' '}
          <a href={MAKER_URL} {...OUTSIDE}>
            {MAKER}
          </a>
          , under the agpl license. the{' '}
          <a href={NOTICE_URL} {...OUTSIDE}>
            notice file
          </a>{' '}
          says how to reuse it.
        </p>
        <a className="button open-code" href={REPO_URL} {...OUTSIDE}>
          read the code on github
        </a>
      </div>
      <ul>
        {POINTS.map(({ title, text }) => (
          <li key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default OpenSource
