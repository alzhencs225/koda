/** Two peaks, one the reflection of the other. */
function Wordmark({ href }: { href: string }) {
  return (
    <a className="wordmark" href={href} aria-label="koda.gg home">
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <path d="M2 13 10 3l5 6 3-3 8 7z" fill="var(--moon)" />
        <path d="M2 15h24l-8 7-3-3-5 6z" fill="var(--mist)" opacity=".55" />
      </svg>
      koda.gg
    </a>
  )
}

export default Wordmark
