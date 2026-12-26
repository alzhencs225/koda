import { useEffect, useRef } from 'react'
import { TABS } from '../utils/useRoute'

/** True where a letter belongs to the page: a field, or an open window. */
const isTaken = (target: EventTarget | null) =>
  document.querySelector('dialog[open]') !== null ||
  (target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select')))

/** 1 to 5 open the pages, and p starts or pauses autopilot. */
export function useShortcuts(on: boolean, onPause: () => void) {
  const pause = useRef(onPause)
  useEffect(() => {
    pause.current = onPause
  })
  useEffect(() => {
    if (!on) return
    function press(event: KeyboardEvent) {
      const { key, ctrlKey, metaKey, altKey, repeat, target } = event
      if (ctrlKey || metaKey || altKey || repeat || isTaken(target)) return
      const tab = /^[1-9]$/.test(key) ? TABS[Number(key) - 1] : undefined
      if (tab) location.hash = `#/app/${tab}`
      else if (key.toLowerCase() === 'p') pause.current()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [on])
}
