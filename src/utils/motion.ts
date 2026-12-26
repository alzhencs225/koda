import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

/** You asked for less movement, here in koda or on your computer. */
export const prefersCalm = () =>
  document.documentElement.dataset.motion === 'off' ||
  matchMedia('(prefers-reduced-motion: reduce)').matches

/** Glides from the last number to the new one. */
export function useGlide(target: number, ms = 600): number {
  const [shown, setShown] = useState(target)
  const current = useRef(target)

  useEffect(() => {
    const from = current.current
    if (from === target) return
    const start = performance.now()
    const length = prefersCalm() ? 0 : ms
    let frame = requestAnimationFrame(function tick(now) {
      const t = length === 0 ? 1 : Math.min(1, (now - start) / length)
      current.current = from + (target - from) * (1 - (1 - t) ** 3)
      setShown(current.current)
      if (t < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, ms])

  return shown
}

/** True while the element is on screen. */
export function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])

  return visible
}
