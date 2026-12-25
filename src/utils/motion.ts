import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

export const prefersCalm = () =>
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

/**
 * How far the page has scrolled through a tall element, from 0 to 1. It is
 * also set as --p on the element, so CSS can follow every pixel.
 */
export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  steps: number,
): number {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { top, height } = element.getBoundingClientRect()
      const p = Math.min(1, Math.max(0, -top / (height - innerHeight)))
      element.style.setProperty('--p', p.toFixed(4))
      setStep(Math.min(steps - 1, Math.floor(p * steps)))
    }
    measure()
    addEventListener('scroll', measure, { passive: true })
    addEventListener('resize', measure)
    return () => {
      removeEventListener('scroll', measure)
      removeEventListener('resize', measure)
    }
  }, [ref, steps])

  return step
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

/** Tells buttons and the top scene where the pointer is, so they can follow. */
export function trackPointer() {
  addEventListener(
    'pointermove',
    (event) => {
      if (!(event.target instanceof Element)) return
      // From -1 to 1, so the scene at the top can lean with the pointer.
      const hero = event.target.closest<HTMLElement>('.hero')
      hero?.style.setProperty('--mx', String((event.clientX / innerWidth) * 2 - 1))
      hero?.style.setProperty('--my', String((event.clientY / innerHeight) * 2 - 1))
      const button = event.target.closest<HTMLElement>('button, .button')
      if (!button) return
      const box = button.getBoundingClientRect()
      button.style.setProperty('--x', `${event.clientX - box.left}px`)
      button.style.setProperty('--y', `${event.clientY - box.top}px`)
    },
    { passive: true },
  )
}
