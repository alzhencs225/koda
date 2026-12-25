import { useEffect, useRef, useState } from 'react'
import { prefersCalm, useOnScreen } from '../utils/motion'

const WIDTH = 400
const HEIGHT = 190
const PAD = 22
const PLAY_MS = 3_600

/** Time from 0 to 1000, and the price compared with the first one. */
type Point = number[]

interface WinChartProps {
  symbol: string
  points: Point[]
  paidUsd: number
  returnedUsd: number
  /** Waits a little, so charts next to each other start one by one. */
  delayMs: number
}

/** The part of the line that was drawn so far, with its moving end. */
function partOf(points: Point[], time: number): Point[] {
  const next = points.findIndex((point) => point[0] > time)
  if (next === -1) return points
  if (next === 0) return [points[0]]
  const a = points[next - 1]
  const b = points[next]
  const share = (time - a[0]) / (b[0] - a[0])
  return [...points.slice(0, next), [time, a[1] + (b[1] - a[1]) * share]]
}

/**
 * Plays one real trade like a video: the price draws itself, the view zooms out
 * as it climbs, and the result counts up. It runs each time it comes on screen.
 */
function WinChart({
  symbol,
  points,
  paidUsd,
  returnedUsd,
  delayMs,
}: WinChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const line = useRef<SVGPathElement>(null)
  const area = useRef<SVGPathElement>(null)
  const start = useRef<SVGLineElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  const times = useRef<HTMLElement>(null)
  const money = useRef<HTMLSpanElement>(null)
  const visible = useOnScreen(box)
  const [run, setRun] = useState(0)
  const [done, setDone] = useState(true)

  useEffect(() => {
    const first = points[0][1]
    let low = first
    let high = first * 1.15

    /** Draws one moment, from 0 to 1. Skips React, so it stays smooth. */
    function draw(progress: number) {
      const shown = partOf(points, progress * 1000)
      const prices = shown.map((point) => point[1])
      const end = shown[shown.length - 1]
      // The view follows a little late, like a camera.
      const follow = progress === 1 ? 1 : 0.14
      low += (Math.min(...prices) - low) * follow
      high += (Math.max(...prices, first * 1.15) - high) * follow
      // The line always fills most of the width, however short it is.
      const wide = Math.max(end[0], 120) / 0.94
      const x = (at: number) => (at / wide) * WIDTH
      const y = (price: number) =>
        HEIGHT - PAD - ((price - low) / (high - low)) * (HEIGHT - PAD * 2)
      const path = shown
        .map((point) => `${x(point[0]).toFixed(1)} ${y(point[1]).toFixed(1)}`)
        .join('L')
      const right = x(end[0]).toFixed(1)
      line.current?.setAttribute('d', `M${path}`)
      area.current?.setAttribute(
        'd',
        `M${path}L${right} ${HEIGHT}L0 ${HEIGHT}Z`,
      )
      const paid = y(first).toFixed(1)
      start.current?.setAttribute('y1', paid)
      start.current?.setAttribute('y2', paid)
      if (dot.current) {
        dot.current.style.left = `${(x(end[0]) / WIDTH) * 100}%`
        dot.current.style.top = `${(y(end[1]) / HEIGHT) * 100}%`
      }
      // A plain count to the real result. It does not follow the price.
      const value = paidUsd + (returnedUsd - paidUsd) * progress ** 2
      const won = Math.round(value - paidUsd).toLocaleString('en-US')
      if (times.current) {
        times.current.textContent = `${(value / paidUsd).toFixed(1)}x`
      }
      if (money.current) money.current.textContent = `+$${won}`
    }

    if (!visible || prefersCalm()) {
      draw(1)
      return
    }
    let frame = 0
    draw(0)
    const timer = setTimeout(
      () => {
        setDone(false)
        const began = performance.now()
        frame = requestAnimationFrame(function tick(now) {
          const t = Math.min(1, Math.max(0, now - began) / PLAY_MS)
          // Slow at first, quick in the middle, and a soft landing.
          draw(t * t * (3 - 2 * t))
          if (t < 1) frame = requestAnimationFrame(tick)
          else setDone(true)
        })
      },
      run === 0 ? delayMs : 0,
    )
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      setDone(true)
    }
  }, [visible, run, points, paidUsd, returnedUsd, delayMs])

  return (
    <div ref={box} className={done ? 'win-play done' : 'win-play'}>
      <p className="win-score" aria-hidden="true">
        <strong ref={times} />
        <span ref={money} />
      </p>
      <div className="win-plot" aria-hidden="true">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
          <path ref={area} className="win-area" />
          <line ref={start} className="win-start" x1="0" x2={WIDTH} />
          <path ref={line} className="win-line" />
        </svg>
        <span ref={dot} className="win-dot" />
      </div>
      <button
        type="button"
        className="win-again"
        aria-label={`play again, ${symbol}`}
        onClick={() => setRun(run + 1)}
      >
        play again
      </button>
    </div>
  )
}

export default WinChart
