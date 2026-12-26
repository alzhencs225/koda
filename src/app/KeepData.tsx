import { useEffect, useState } from 'react'

type Answer = 'asking' | 'kept' | 'may clear' | 'refused'

/** Browsers may clear old websites when a disk is full, unless you ask. */
function KeepData() {
  const [answer, setAnswer] = useState<Answer>('asking')

  useEffect(() => {
    // Missing in old browsers, and on pages without a secure address.
    navigator.storage
      ?.persisted?.()
      .then((kept) => setAnswer(kept ? 'kept' : 'may clear'))
      .catch(() => {})
  }, [])

  if (answer === 'asking') return null
  if (answer === 'kept') {
    return (
      <p className="fine" role="status">
        this browser keeps your data, also when the disk is nearly full.
      </p>
    )
  }
  return (
    <>
      <p className="fine" role="status">
        {answer === 'refused'
          ? 'the browser said no for now. it often says yes once you use koda more, or put it on your home screen. a backup is always safe.'
          : 'this browser may clear koda when the disk is nearly full, or after a long time away.'}
      </p>
      <button
        type="button"
        className="small-button"
        onClick={() =>
          navigator.storage
            .persist()
            .then((kept) => setAnswer(kept ? 'kept' : 'refused'))
            .catch(() => setAnswer('refused'))
        }
      >
        ask the browser to keep it
      </button>
    </>
  )
}

export default KeepData
