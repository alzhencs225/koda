import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listenTo, listenToAll } from './listen'

class FakeSocket {
  static all: FakeSocket[] = []
  sent: { id: number; method: string }[] = []
  onopen?: () => void
  onclose?: (() => void) | null
  onmessage?: ((event: { data: string }) => void) | null
  closed = false
  url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.all.push(this)
  }
  send(text: string) {
    this.sent.push(JSON.parse(text))
  }
  close() {
    this.closed = true
  }
  say(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) })
  }
}

const move = (err: unknown, signature?: string) => ({
  method: 'logsNotification',
  params: { result: { value: { err, signature } } },
})

beforeEach(() => {
  FakeSocket.all = []
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeSocket)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('rings for real trades of every wallet, and not for failed ones', () => {
  const onMove = vi.fn()
  const listener = listenTo('https://my.rpc/key', ['a', 'b'], onMove)
  const [socket] = FakeSocket.all
  expect(socket.url).toBe('wss://my.rpc/key')
  socket.onopen?.()
  expect(socket.sent.map((item) => item.method)).toEqual([
    'logsSubscribe',
    'logsSubscribe',
  ])
  socket.say({ id: 1, result: 5 })
  expect(listener.ready()).toBe(false)
  socket.say({ id: 2, result: 6 })
  expect(listener.ready()).toBe(true)
  socket.say(move({ InstructionError: [] }))
  expect(onMove).not.toHaveBeenCalled()
  socket.say(move(null))
  expect(onMove).toHaveBeenCalledOnce()
  listener.stop()
  expect(socket.closed).toBe(true)
})

it('connects again after a break, and never after a stop', () => {
  const listener = listenTo('', ['a'], () => {})
  FakeSocket.all[0].onclose?.()
  expect(listener.ready()).toBe(false)
  vi.advanceTimersByTime(5_000)
  expect(FakeSocket.all).toHaveLength(2)
  FakeSocket.all[1].onclose?.()
  listener.stop()
  vi.advanceTimersByTime(600_000)
  expect(FakeSocket.all).toHaveLength(2)
})

it('stays quiet when a connection refuses to listen', () => {
  const listener = listenTo('', ['a'], () => {})
  FakeSocket.all[0].onopen?.()
  FakeSocket.all[0].say({ id: 1, error: { message: 'no' } })
  expect(listener.ready()).toBe(false)
  listener.stop()
})

it('connects again when a wallet was forgotten', () => {
  const listener = listenTo('', ['a', 'b'], () => {})
  FakeSocket.all[0].onopen?.()
  FakeSocket.all[0].say({ id: 1, result: 5 })
  vi.advanceTimersByTime(16_000)
  expect(FakeSocket.all).toHaveLength(2)
  FakeSocket.all[1].onopen?.()
  FakeSocket.all[1].say({ id: 1, result: 5 })
  FakeSocket.all[1].say({ id: 2, result: 6 })
  vi.advanceTimersByTime(60_000)
  expect(listener.ready()).toBe(true)
  expect(FakeSocket.all).toHaveLength(2)
  listener.stop()
})

it('rings once when two services tell the same trade', () => {
  const onMove = vi.fn()
  const listener = listenToAll(['https://one', 'https://two'], ['a'], onMove)
  const [one, two] = FakeSocket.all
  one.onopen?.()
  one.say({ id: 1, result: 5 })
  expect(listener.ready()).toBe(true)
  two.say(move(null, 'x'))
  one.say(move(null, 'x'))
  expect(onMove).toHaveBeenCalledOnce()
  one.say(move(null, 'y'))
  expect(onMove).toHaveBeenCalledTimes(2)
  listener.stop()
  expect([one.closed, two.closed]).toEqual([true, true])
})
