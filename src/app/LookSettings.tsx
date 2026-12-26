import { CHOICES, setPref, usePrefs } from '../state/prefs'
import type { Prefs } from '../state/prefs'
import { playTrade } from '../utils/sound'

const TEXT: Record<keyof Prefs, { title: string; note?: string }> = {
  accent: { title: 'color' },
  background: { title: 'background' },
  tones: {
    title: 'up and down',
    note: 'blue and orange are easier to tell apart if green and red look alike to you.',
  },
  size: { title: 'text size' },
  motion: { title: 'movement' },
  money: {
    title: 'my money',
    note: 'blurred makes your amounts hard to read for people next to you, but not everywhere: windows for a new trade still show them. point at one to read it.',
  },
  sound: {
    title: 'sound for each trade',
    note: 'two short notes, while koda is open.',
  },
  keys: {
    title: 'keyboard shortcuts',
    note: '1 to 5 open the pages. p starts or pauses autopilot, in practice only.',
  },
}

const NAMES = Object.keys(TEXT) as (keyof Prefs)[]

/** Colors, size, movement, sound and keys. Kept in this browser. */
function LookSettings() {
  const prefs = usePrefs()
  return (
    <div className="rows">
      {NAMES.map((name) => (
        <div key={name} className="pref">
          <div>
            <p id={`pref-${name}`}>{TEXT[name].title}</p>
            {TEXT[name].note && <p className="fine">{TEXT[name].note}</p>}
          </div>
          <div
            className="chips small"
            role="group"
            aria-labelledby={`pref-${name}`}
          >
            {CHOICES[name].map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={prefs[name] === choice}
                onClick={() => {
                  setPref(name, choice as never)
                  if (name === 'sound' && choice === 'on') playTrade('buy')
                }}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export default LookSettings
