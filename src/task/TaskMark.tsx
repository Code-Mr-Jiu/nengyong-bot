import type { ReactNode } from 'react'
import type { TaskView } from '../../shared/bridge'
import appIcon from '../appIcon.webp'
import { ModelLogo } from '../settings/ModelLogo'

/** Who works on a task, as a mark: the maker of the coding agent it handed the work to, or the app itself. */
export function TaskMark({ task, size, children }: { task: TaskView; size: number; children?: ReactNode }) {
  return (
    <span className="relative shrink-0">
      {task.agent ? (
        <ModelLogo model={task.agent.name} size={size} />
      ) : (
        <img src={appIcon} alt="" style={{ width: size, height: size }} className="block" />
      )}
      {children}
    </span>
  )
}
