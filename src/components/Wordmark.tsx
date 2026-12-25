import { MARK, MARK_CUT } from '../utils/mark'

function Wordmark({ href }: { href: string }) {
  return (
    <a className="wordmark" href={href} aria-label="koda.gg home">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={MARK} fill="var(--moon)" />
        <path d={MARK_CUT} fill="var(--night)" />
      </svg>
      koda.gg
    </a>
  )
}

export default Wordmark
