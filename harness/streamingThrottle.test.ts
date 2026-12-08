import { afterEach, expect, it, vi } from 'vitest'
import { STREAMING_INTERVAL_MS, streamingThrottle } from './streamingThrottle'

afterEach(() => {
  vi.useRealTimers()
})

it('sends the first text at once, then only the latest one per interval', () => {
  vi.useFakeTimers()
  const send = vi.fn()
  const stream = streamingThrottle(send)
  stream('a')
  stream('ab')
  stream('abc')
  expect(send.mock.calls).toEqual([['a']])
  vi.advanceTimersByTime(STREAMING_INTERVAL_MS)
  expect(send.mock.calls).toEqual([['a'], ['abc']])
  vi.advanceTimersByTime(STREAMING_INTERVAL_MS)
  expect(send).toHaveBeenCalledTimes(2)
})

it('sends the end at once and drops the text still waiting, so nothing arrives after it', () => {
  vi.useFakeTimers()
  const send = vi.fn()
  const stream = streamingThrottle(send)
  stream('a')
  stream('ab')
  stream('')
  vi.advanceTimersByTime(STREAMING_INTERVAL_MS * 2)
  expect(send.mock.calls).toEqual([['a'], ['']])
  stream('next')
  expect(send.mock.calls.at(-1)).toEqual(['next'])
})
