import Credit from '../components/Credit'
import Wordmark from '../components/Wordmark'
import { NOTICE_URL, REPO_URL } from '../utils/credit'

/** At the bottom of the website and of the privacy and terms pages. */
function SiteFooter() {
  return (
    <footer className="site-footer">
      <Wordmark href="#/" />
      <div>
        <Credit />
        <p>
          not financial advice, and trades can lose money. koda.gg is not
          connected to fomo, pump.fun, mofo.gg or jupiter.
        </p>
      </div>
      <nav aria-label="more">
        <a href="#/privacy">privacy</a>
        <a href="#/terms">terms</a>
        <a href={NOTICE_URL} target="_blank" rel="noopener noreferrer">
          reuse koda
        </a>
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
          source code
        </a>
      </nav>
    </footer>
  )
}

export default SiteFooter
