const RIDGE =
  'M0 535 120 520 200 528 300 498 380 512 470 480 540 500 610 492 680 430 720 445 780 380 850 330 900 348 960 312 1040 326 1120 262 1220 282 1320 205 1440 150V560H0Z'
const FAR_RIDGE =
  'M0 500 160 470 290 482 420 440 560 456 700 405 860 418 1000 345 1130 362 1260 290 1440 235V560H0Z'

/** Your copy is the same climb, a little smaller, below the shoreline. */
const COPY = 'translate(0 532) scale(1 0.42)'

const LINE = RIDGE.replace('V560H0Z', '')

/** Spread by a fixed rule, so the sky looks the same on every visit. */
const STARS = Array.from({ length: 34 }, (_, i) => ({
  cx: (i * 397) % 1440,
  cy: 20 + ((i * 173) % 290),
  r: 1 + (i % 3) * 0.6,
}))

/** A price chart as a mountain ridge, with your copy climbing below it. */
function LakeScene() {
  return (
    <svg
      className="lake"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--night)' }} />
          <stop offset="1" stopColor="#20262b" />
        </linearGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop offset="0" stopColor="#15191d" />
          <stop offset="1" stopColor="#050607" />
        </linearGradient>
        <linearGradient id="rock" x2="0" y2="1">
          <stop offset="0" stopColor="#0e1113" />
          <stop offset="1" stopColor="#070809" />
        </linearGradient>
      </defs>

      <rect width="1440" height="562" fill="url(#sky)" />
      <g className="stars">
        {STARS.map((star) => (
          <circle key={star.cx} {...star} />
        ))}
      </g>
      <circle className="moon" cx="985" cy="180" r="62" fill="#ffd447" />
      <path className="far-ridge" d={FAR_RIDGE} fill="#181c20" />
      <path d={RIDGE} fill="url(#rock)" />
      <path
        d={LINE}
        fill="none"
        stroke="#f3f5f4"
        strokeWidth="3"
        pathLength="1"
        className="ridge-line"
      />
      <circle
        className="runner"
        r="7"
        fill="#f3f5f4"
        style={{ offsetPath: `path('${LINE}')` }}
      />

      <rect y="560" width="1440" height="340" fill="url(#water)" />
      <g transform={COPY}>
        <path d={FAR_RIDGE} fill="#101316" />
        <path d={RIDGE} fill="#090b0c" />
        <path
          d={LINE}
          fill="none"
          stroke="#ffd447"
          strokeWidth="3"
        pathLength="1"
        className="ridge-line"
        />
        <circle
          className="runner late"
          r="7"
          fill="#ffd447"
          style={{ offsetPath: `path('${LINE}')` }}
        />
      </g>
      <g stroke="#3a434a" strokeWidth="2" strokeLinecap="round" className="ripples">
        <path d="M80 612h150M330 640h90M1130 604h170M1010 742h120M150 742h210M560 806h130M1230 800h120" />
      </g>
      <path d="M0 560H1440" stroke="#7d8a93" strokeWidth="1.5" opacity=".6" />

      <g className="lake-labels">
        <circle cx="610" cy="492" r="8" fill="#f3f5f4" />
        <text x="610" y="532" textAnchor="middle" fill="#f3f5f4">
          they buy
        </text>
        <circle cx="850" cy="330" r="8" fill="#f3f5f4" />
        <text x="850" y="306" textAnchor="middle" fill="#f3f5f4">
          they sell
        </text>
        <circle cx="610" cy="739" r="8" fill="#ffd447" />
        <text x="610" y="777" textAnchor="middle" fill="#ffd447">
          you buy
        </text>
        <circle cx="850" cy="671" r="8" fill="#ffd447" />
        <text x="850" y="649" textAnchor="middle" fill="#ffd447">
          you sell
        </text>
      </g>
    </svg>
  )
}

export default LakeScene
