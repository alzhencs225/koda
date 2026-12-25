import { PUBLIC_RPC_URL } from './services'

// Solana can say when a wallet does something, the moment it happens. koda uses
// that only as a doorbell: it still reads and checks the transaction itself.

const RECONNECT_MS = 5_000
const MAX_RECONNECT_MS = 60_000
/** The free connection closes quiet lines, so say hello now and then. */
const HELLO_MS = 30_000

export interface Listener {
  /** True while every wallet is being listened to. */
  ready: () => boolean
  stop: () => void
}

/** Calls you when one of the wallets makes a transaction. */
export function listenTo(
  rpcUrl: string,
  wallets: string[],
  onMove: () => void,
): Listener {
  let socket: WebSocket | undefined
  let hello: ReturnType<typeof setInterval> | undefined
  let again: ReturnType<typeof setTimeout> | undefined
  let accepted = 0
  let wait = RECONNECT_MS
  let stopped = false

  function close() {
    clearInterval(hello)
    accepted = 0
    if (!socket) return
    socket.onclose = null
    socket.onmessage = null
    socket.close()
    socket = undefined
  }

  function retry() {
    close()
    if (stopped) return
    again = setTimeout(open, wait)
    wait = Math.min(wait * 2, MAX_RECONNECT_MS)
  }

  function open() {
    try {
      socket = new WebSocket((rpcUrl || PUBLIC_RPC_URL).replace(/^http/, 'ws'))
    } catch {
      retry()
      return
    }
    const send = (id: number, method: string, params?: unknown[]) =>
      socket?.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }))

    socket.onopen = () => {
      wallets.forEach((wallet, index) =>
        send(index + 1, 'logsSubscribe', [
          { mentions: [wallet] },
          { commitment: 'confirmed' },
        ]),
      )
      hello = setInterval(() => send(0, 'getHealth'), HELLO_MS)
    }
    socket.onmessage = ({ data }) => {
      let message: {
        id?: number
        error?: unknown
        method?: string
        params?: { result?: { value?: { err?: unknown } } }
      }
      try {
        message = JSON.parse(String(data))
      } catch {
        return
      }
      if (message.id && message.error) return
      if (message.id) {
        accepted += 1
        wait = RECONNECT_MS
      }
      if (message.method === 'logsNotification') {
        if (!message.params?.result?.value?.err) onMove()
      }
    }
    socket.onclose = retry
  }

  if (wallets.length > 0) open()
  return {
    ready: () => wallets.length > 0 && accepted >= wallets.length,
    stop: () => {
      stopped = true
      clearTimeout(again)
      close()
    },
  }
}
