import { useState } from 'react'

/** The website you are on, so a remix of koda shares its own address. */
const pageLink = (page: string) =>
  `${location.origin}${location.pathname}#/app/${page}`

/** Copies the address of a page in the app, to send to a friend. */
function CopyLink({ page, label }: { page: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'refused'>('idle')
  const link = pageLink(page)

  return (
    <>
      <button
        type="button"
        className="small-button"
        onClick={() =>
          navigator.clipboard
            .writeText(link)
            .then(() => setState('copied'))
            .catch(() => setState('refused'))
        }
      >
        {state === 'copied' ? 'link copied' : label}
      </button>
      {state === 'refused' && (
        <input
          className="copy-link mono"
          aria-label="the link"
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
        />
      )}
    </>
  )
}

export default CopyLink
