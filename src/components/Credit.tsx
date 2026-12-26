import { LICENSE_URL, MAKER, MAKER_URL, REPO_URL } from '../utils/credit'

const OUTSIDE = { target: '_blank', rel: 'noopener noreferrer' }

/**
 * The author attribution. The license (section 7b, see NOTICE.md) asks every
 * published version of koda to keep it where people can see it.
 */
function Credit() {
  return (
    <p className="credit">
      <a href={REPO_URL} {...OUTSIDE}>
        koda
      </a>{' '}
      by{' '}
      <a href={MAKER_URL} {...OUTSIDE}>
        {MAKER}
      </a>
      . free and open source under the{' '}
      <a href={LICENSE_URL} {...OUTSIDE}>
        agpl license
      </a>
      .
    </p>
  )
}

export default Credit
