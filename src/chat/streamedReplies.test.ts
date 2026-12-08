import { expect, it } from 'vitest'
import { createStreamedReplies } from './streamedReplies'

it('says when a reply starts or ends, and keeps its last text after it ended', () => {
  const replies = createStreamedReplies()
  expect(replies.set('chief', '正')).toBe(true)
  expect(replies.set('chief', '正在')).toBe(false)
  expect(replies.set('chief', '')).toBe(true)
  expect(replies.set('chief', '')).toBe(false)
  expect(replies.of('chief')).toBe('正在')
  expect(replies.of('secretary')).toBe('')
})
