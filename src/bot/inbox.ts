import { COMMANDS } from './commands'

// Reads what you write to your own Telegram bot. Anyone can find a bot and
// write to it, so everything outside your chat is ignored.

const WAIT_S = 50
const RETRY_MS = 15_000

interface Update {
  update_id: number
  message?: { chat?: { id?: number }; text?: string }
}

/** Only messages from your own chat. */
export function ownMessages(updates: Update[], chat: string): string[] {
  return updates.flatMap(({ message }) =>
    message?.text && String(message.chat?.id) === chat ? [message.text] : [],
  )
}

/** Asks again and again. Never throws, and never shows the secret address. */
export async function readInbox(
  token: string,
  chat: string,
  onMessage: (text: string) => void,
  onProblem: () => void,
): Promise<never> {
  const ask = async (method: string, body: object) => {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout((WAIT_S + 10) * 1000),
    })
    if (!response.ok) throw new Error(`telegram answered ${response.status}`)
    return (await response.json()) as { result: Update[] }
  }
  const after = (updates: Update[], before: number) =>
    updates.reduce((next, item) => Math.max(next, item.update_id + 1), before)

  // Shows the commands in Telegram's own menu. Fine without it.
  await ask('setMyCommands', { commands: COMMANDS }).catch(() => {})

  let offset: number | null = null
  let troubled = false
  for (;;) {
    try {
      if (offset === null) {
        // What you wrote while the bot was off is too old to act on.
        const { result } = await ask('getUpdates', { offset: -1 })
        offset = after(result, 0)
      }
      const { result } = await ask('getUpdates', {
        offset,
        timeout: WAIT_S,
        allowed_updates: ['message'],
      })
      offset = after(result, offset)
      troubled = false
      ownMessages(result, chat).forEach(onMessage)
    } catch {
      if (!troubled) onProblem()
      troubled = true
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
    }
  }
}
