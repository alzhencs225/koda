import { useState } from 'react'
import TraderFace from '../components/TraderFace'
import { SAMPLE_TRADERS } from '../engine/sampleData'

const NEEDED = [1, 2, 3, 4, 5]

/** Tap traders to make them buy, and see when koda joins in. */
function AgreeDemo() {
  const [needed, setNeeded] = useState(2)
  const [bought, setBought] = useState<string[]>(['sample-otis'])
  const agreed = bought.length >= needed

  function toggle(id: string) {
    setBought((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  return (
    <section className="band agree-band">
      <div>
        <h2 className="rise">one trader is a hunch. three is a pattern.</h2>
        <p className="lead rise">
          tell koda to wait until enough of your traders buy the same coin
          within an hour. tap a few to try it.
        </p>
      </div>

      <div className={agreed ? 'agree agreed' : 'agree'}>
        <div className="agree-crew">
          {SAMPLE_TRADERS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={bought.includes(id)}
              onClick={() => toggle(id)}
            >
              <TraderFace id={id} />
              <span>
                {name} {bought.includes(id) ? 'bought' : 'is waiting'}
              </span>
            </button>
          ))}
        </div>
        <div className="agree-needed">
          <span id="needed">wait for</span>
          <div className="chips small" role="group" aria-labelledby="needed">
            {NEEDED.map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={needed === count}
                onClick={() => setNeeded(count)}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
        <p className="agree-result" role="status">
          <strong>{agreed ? 'koda buys' : 'koda waits'}</strong>
          {bought.length} of {needed} bought biscuit
        </p>
      </div>
    </section>
  )
}

export default AgreeDemo
