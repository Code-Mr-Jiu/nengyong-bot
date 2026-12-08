import { useSyncExternalStore } from 'react'

export type StreamedReplies = ReturnType<typeof createStreamedReplies>

/**
 * The text of each bot's reply as it streams in, outside React state so that a token renders only the bubble that shows
 * it. `set` says when a reply starts or ends, for the thread's `isStreaming`; '' ends it and keeps the last text, so the
 * bubble never blanks before it goes.
 */
export function createStreamedReplies() {
  let texts: Record<string, string> = {}
  let streamingIds: ReadonlySet<string> = new Set()
  const listeners = new Set<() => void>()
  return {
    of: (botId: string) => texts[botId] ?? '',
    set(botId: string, text: string): boolean {
      const wasStreaming = streamingIds.has(botId)
      if (!text) {
        streamingIds = new Set([...streamingIds].filter((id) => id !== botId))
        return wasStreaming
      }
      streamingIds = new Set([...streamingIds, botId])
      texts = { ...texts, [botId]: text }
      for (const listener of listeners) listener()
      return !wasStreaming
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export function useStreamedReply(replies: StreamedReplies, botId: string): string {
  return useSyncExternalStore(replies.subscribe, () => replies.of(botId))
}
