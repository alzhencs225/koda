import { useEffect, useRef, useState } from 'react'
import { vault } from '../state/vault'
import type { ActivityItem, Mode } from '../types/koda'
import { formatSignedUsd, formatUsd } from '../utils/format'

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

/** Shows a computer notification for a trade while koda is in the background. */
export function useTradeAlerts(mode: Mode, latest: ActivityItem | undefined) {
  const seen = useRef(latest?.id)
  useEffect(() => {
    if (!latest || latest.id === seen.current) return
    seen.current = latest.id
    if (latest.outcome === 'skipped' || !document.hidden || !isOn()) return
    const sold = latest.outcome === 'sold'
    try {
      const note = new Notification(
        mode === 'live'
          ? `koda wants to ${sold ? 'sell' : 'buy'} ${latest.symbol}`
          : `koda ${sold ? 'sold' : 'bought'} ${latest.symbol}`,
        {
          body: mode === 'live'
            ? 'open your wallet to say yes or no.'
            : sold
            ? formatSignedUsd(latest.resultUsd ?? 0)
            : `${formatUsd(latest.amountUsd)} with ${latest.traderName}`,
          tag: 'koda-trade',
        },
      )
      note.onclick = () => {
        window.focus()
        note.close()
      }
    } catch {
      // Phones only allow this for installed apps.
    }
  }, [mode, latest])
}
