import { useEffect, useRef, useState } from 'react'
import { getPrefs } from '../state/prefs'
import { vault } from '../state/vault'
import type { ActivityItem, Mode } from '../types/koda'
import { formatSignedUsd, formatUsd } from '../utils/format'
import { playTrade } from '../utils/sound'

const KEY = 'koda_alerts'
const SUPPORTED = 'Notification' in window

function isOn(): boolean {
  try {
    return (
      SUPPORTED &&
      Notification.permission === 'granted' &&
      vault.getItem(KEY) === 'on'
    )
  } catch {
    return false
  }
}

/** A computer notification, but only while koda is in the background. */
export function notify(title: string, body: string, tag: string) {
  if (!document.hidden || !isOn()) return
  try {
    const note = new Notification(title, { body, tag })
    note.onclick = () => {
      window.focus()
      note.close()
    }
  } catch {
    // Phones only allow this for installed apps.
  }
}

/** The switch in settings. The browser asks for permission the first time. */
export function useAlertSwitch() {
  const [on, setOn] = useState(isOn)
  const [refused, setRefused] = useState(false)
  async function change(wanted: boolean) {
    const allowed =
      !wanted || (await Notification.requestPermission()) === 'granted'
    setRefused(!allowed)
    try {
      vault.setItem(KEY, wanted && allowed ? 'on' : 'off')
    } catch {
      // Storage is blocked, so the switch stays off.
    }
    setOn(isOn())
  }
  return { supported: SUPPORTED, on, refused, change }
}

/**
 * Plays a sound for a new trade, and shows a computer notification while koda
 * is in the background. Takes the latest trade, without skipped buys.
 */
export function useTradeAlerts(mode: Mode, latest: ActivityItem | undefined) {
  const seen = useRef({ mode, id: latest?.id })
  useEffect(() => {
    // The other mode has its own trades. Looking at them is not news.
    const isNews = seen.current.mode === mode && seen.current.id !== latest?.id
    seen.current = { mode, id: latest?.id }
    if (!latest || !isNews) return
    const sold = latest.outcome === 'sold'
    const { sound, money } = getPrefs()
    if (sound === 'on') playTrade(sold ? 'sell' : 'buy')
    notify(
      mode === 'live'
        ? `koda wants to ${sold ? 'sell' : 'buy'} ${latest.symbol}`
        : `koda ${sold ? 'sold' : 'bought'} ${latest.symbol}`,
      mode === 'live'
        ? 'open your wallet to say yes or no.'
        : money === 'blurred'
          ? 'open koda to see how much.'
          : sold
            ? formatSignedUsd(latest.resultUsd ?? 0)
            : `${formatUsd(latest.amountUsd)} with ${latest.traderName}`,
      'koda-trade',
    )
  }, [mode, latest])
}
