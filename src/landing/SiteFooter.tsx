import Wordmark from '../components/Wordmark'

/** At the bottom of the website and of the privacy and terms pages. */
function SiteFooter() {
  return (
    <footer className="site-footer">
      <Wordmark href="#/" />
      <p>
        not financial advice, and trades can lose money. koda.gg is not
        connected to fomo, pump.fun, mofo.gg or jupiter.
      </p>
      <nav aria-label="more">
        <a href="#/privacy">privacy</a>
        <a href="#/terms">terms</a>
        <a
          href="https://github.com/alzhencs225/koda"
          target="_blank"
          rel="noopener noreferrer"
        >
          source code
        </a>
      </nav>
    </footer>
  )
}

export default SiteFooter
