import { createContext, useContext } from 'react'
import type { TaskView } from '../shared/bridge'
import type { TaskProcess } from '../shared/taskProcess'

/** Every bot's tasks as the renderer knows them: for a task's card in any chat, the island and its live view in the panel. */
export interface Tasks {
  tasksOf: (botId: string) => TaskView[] // its latest, as its panel lists them
  processOf: (botId: string, taskId: string) => TaskProcess | undefined // undefined until it was read or took a step
  mainModel: string | null // what a task without a model of its own runs on
  runningLimit: number // how many run at once; the rest wait
  stop: (botId: string, taskId: string) => void
}

export const TasksContext = createContext<Tasks | null>(null)

export function useTasks(): Tasks {
  const value = useContext(TasksContext)
  if (!value) throw new Error('useTasks needs a <TasksContext> above it')
  return value
}
