import { expect, it } from 'vitest'
import type { TaskView } from '../../shared/bridge'
import { earlierInSession } from './earlierInSession'

const task = (id: string, continues?: string): TaskView => ({
  id,
  title: id,
  status: 'done',
  statusText: '',
  createdAt: 0,
  endedAt: 1,
  requestedBy: null,
  isRoutine: false,
  continues,
})

it('lists the tasks a task took up one after another, oldest first', () => {
  const tasks = [task('t3', 't2'), task('t2', 't1'), task('t1'), task('other')]
  expect(earlierInSession(tasks, task('t3', 't2')).map(({ id }) => id)).toEqual(['t1', 't2'])
})

it('stops where the task taken up is no longer listed, and on a loop', () => {
  expect(earlierInSession([task('t2', 'gone')], task('t2', 'gone'))).toEqual([])
  const loop = [task('a', 'b'), task('b', 'a')]
  expect(earlierInSession(loop, task('a', 'b')).map(({ id }) => id)).toEqual(['b'])
})
