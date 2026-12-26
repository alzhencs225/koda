import { useAlertSwitch } from './useAlerts'

/** Alerts from this browser, and where to find the ones without it. */
function AlertSettings() {
  const { supported, on, refused, change } = useAlertSwitch()
  return (
    <>
      <p>
        get a notification for each trade and price alert while koda is open
        in another tab.
      </p>
      {supported ? (
        <button type="button" aria-pressed={on} onClick={() => change(!on)}>
          {on ? 'turn notifications off' : 'turn notifications on'}
        </button>
      ) : (
        <p className="fine">this browser does not have notifications.</p>
      )}
      {refused && (
        <p className="error" role="alert">
          your browser said no. allow notifications for this site in its
          settings, then try again.
        </p>
      )}
      <p className="fine">
        want alerts on your phone while koda is closed? the{' '}
        <a
          href="https://github.com/alzhencs225/koda/blob/main/docs/bot.md"
          target="_blank"
          rel="noopener noreferrer"
        >
          koda bot
        </a>{' '}
        runs on your computer and writes to discord or telegram.
      </p>
    </>
  )
}

export default AlertSettings
