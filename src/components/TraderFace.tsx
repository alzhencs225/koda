import type { ReactNode } from 'react'

const FACES: Record<string, ReactNode> = {
  'sample-fern': (
    <>
      <rect width="48" height="48" fill="#24421c" />
      <ellipse cx="24" cy="29" rx="16" ry="12" fill="#8fd66b" />
      <circle cx="15" cy="17" r="6.500" fill="#8fd66b" />
      <circle cx="33" cy="17" r="6.500" fill="#8fd66b" />
      <circle cx="15" cy="17" r="3.800" fill="#fff" />
      <circle cx="33" cy="17" r="3.800" fill="#fff" />
      <circle cx="16" cy="17" r="2" fill="#12230d" />
      <circle cx="32" cy="17" r="2" fill="#12230d" />
      <path d="M16 31q8 7 16 0" stroke="#12230d" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="13" cy="29" r="2.200" fill="#ff9d8a" />
      <circle cx="35" cy="29" r="2.200" fill="#ff9d8a" />
    </>
  ),
  'sample-otis': (
    <>
      <rect width="48" height="48" fill="#3b3354" />
      <path d="M10 8l9 7h10l9-7v18a14 14 0 0 1-28 0z" fill="#b9a7ec" />
      <circle cx="18" cy="23" r="6.500" fill="#fff" />
      <circle cx="30" cy="23" r="6.500" fill="#fff" />
      <circle cx="18" cy="23" r="3" fill="#171321" />
      <circle cx="30" cy="23" r="3" fill="#171321" />
      <path d="M24 26l3 5h-6z" fill="#ffd447" />
    </>
  ),
  'sample-pip': (
    <>
      <rect width="48" height="48" fill="#52291a" />
      <path d="M9 8l11 8h8l11-8-2 20-13 13L11 28z" fill="#ff8f52" />
      <path d="M11 28l13 3 13-3-13 13z" fill="#fff" />
      <circle cx="18" cy="23" r="2.500" fill="#1d0f09" />
      <circle cx="30" cy="23" r="2.500" fill="#1d0f09" />
      <circle cx="24" cy="37" r="2.500" fill="#1d0f09" />
    </>
  ),
  'sample-mabel': (
    <>
      <rect width="48" height="48" fill="#143c33" />
      <path d="M6 34a18 18 0 0 1 36 0z" fill="#2f8a70" />
      <path d="M16 34l4-9h8l4 9M20 25l-5-5M28 25l5-5" stroke="#143c33" strokeWidth="2" fill="none" />
      <circle cx="24" cy="35" r="9" fill="#a6e8b8" />
      <circle cx="20.500" cy="34" r="1.800" fill="#0c211c" />
      <circle cx="27.500" cy="34" r="1.800" fill="#0c211c" />
      <path d="M21 38q3 2.500 6 0" stroke="#0c211c" strokeWidth="1.600" fill="none" strokeLinecap="round" />
    </>
  ),
  'sample-juno': (
    <>
      <rect width="48" height="48" fill="#17385a" />
      <path d="M11 44V24a13 13 0 0 1 26 0v20z" fill="#0b1524" />
      <path d="M17 44V34q7-6 14 0v10z" fill="#fff" />
      <circle cx="19" cy="22" r="3.500" fill="#fff" />
      <circle cx="29" cy="22" r="3.500" fill="#fff" />
      <circle cx="19.500" cy="22" r="1.700" fill="#0b1524" />
      <circle cx="28.500" cy="22" r="1.700" fill="#0b1524" />
      <path d="M21 26h6l-3 6z" fill="#8fc7ff" />
    </>
  ),
}

/** Wallets get a moon in a phase and color of their own. */
function moonFor(id: string): ReactNode {
  let hash = 0
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) | 0
  const hue = Math.abs(hash) % 360
  const shift = 6 + (Math.abs(hash >> 9) % 14)
  return (
    <>
      <rect width="48" height="48" fill={`hsl(${hue} 30% 17%)`} />
      <circle cx="24" cy="24" r="13" fill={`hsl(${hue} 70% 76%)`} />
      <circle cx={24 + shift} cy="20" r="12" fill={`hsl(${hue} 30% 17%)`} />
    </>
  )
}

function TraderFace({ id }: { id: string }) {
  return (
    <svg className="face" viewBox="0 0 48 48" aria-hidden="true">
      {FACES[id] ?? moonFor(id)}
    </svg>
  )
}

export default TraderFace
