export const STREAMING_INTERVAL_MS = 50

/**
 * A streamed reply sent on at most once per STREAMING_INTERVAL_MS, always its latest text: each send carries the whole
 * reply so far to the window and every device. '' (the reply ended) goes at once and drops the text still waiting.
 */
export function streamingThrottle(send: (text: string) => void) {
  let waiting: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const release = () => {
    if (waiting === null) {
      timer = undefined
      return
    }
    send(waiting)
    waiting = null
    timer = setTimeout(release, STREAMING_INTERVAL_MS)
  }
  return (text: string) => {
    if (!text) {
      clearTimeout(timer)
      timer = undefined
      waiting = null
      send(text)
      return
    }
    if (timer) {
      waiting = text
      return
    }
    send(text)
    timer = setTimeout(release, STREAMING_INTERVAL_MS)
  }
}
