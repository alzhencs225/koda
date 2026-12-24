const RIDGE =
  'M0 520 120 500 200 512 300 470 380 488 470 455 540 475 610 492 680 430 720 445 780 380 850 330 900 372 960 360 1040 430 1120 410 1220 470 1320 450 1440 490V560H0Z'
const FAR_RIDGE =
  'M0 470 160 430 290 452 420 400 560 440 700 390 860 425 1000 330 1130 388 1260 350 1440 420V560H0Z'

/** The shoreline is at y = 560, and everything below it is a reflection. */
const REFLECT = 'translate(0 812) scale(1 -0.45)'

/** A price chart as a mountain ridge, with your copy as its reflection. */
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
          <stop offset="0" stopColor="#050607" />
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
      <circle className="moon" cx="985" cy="235" r="62" fill="#ffd447" />
      <path d={FAR_RIDGE} fill="#181c20" />
      <path d={RIDGE} fill="url(#rock)" />
      <path
        d={RIDGE.replace('V560H0Z', '')}
        fill="none"
        stroke="#f3f5f4"
        strokeWidth="3"
        pathLength="1"
        className="ridge-line"
      />

      <rect y="560" width="1440" height="340" fill="url(#water)" />
      <g transform={REFLECT}>
        <path d={FAR_RIDGE} fill="#101316" />
        <path d={RIDGE} fill="#090b0c" />
        <path
          d={RIDGE.replace('V560H0Z', '')}
          fill="none"
          stroke="#ffd447"
          strokeWidth="3"
        pathLength="1"
        className="ridge-line"
        />
      </g>
      <g className="moonlight" fill="#ffd447">
        <rect x="935" y="640" width="100" height="5" rx="2.5" opacity=".7" />
        <rect x="950" y="656" width="76" height="5" rx="2.5" opacity=".5" />
        <rect x="928" y="672" width="60" height="5" rx="2.5" opacity=".35" />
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
        <circle cx="610" cy="591" r="8" fill="#ffd447" />
        <text x="610" y="628" textAnchor="middle" fill="#ffd447">
          you buy
        </text>
        <circle cx="850" cy="664" r="8" fill="#ffd447" />
        <text x="850" y="699" textAnchor="middle" fill="#ffd447">
          you sell
        </text>
      </g>
    </svg>
  )
}

export default LakeScene
