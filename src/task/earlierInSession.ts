import type { TaskView } from '../../shared/bridge'

/** The tasks before it in its coding agent session, oldest first: the one it took up, the one that took up, and so on. */
export function earlierInSession(tasks: TaskView[], task: TaskView): TaskView[] {
  const others = tasks.filter((other) => other.id !== task.id) // each step back leaves one out: a loop ends
  const taken = others.find((other) => other.id === task.continues)
  return taken ? [...earlierInSession(others, taken), taken] : []
}
