import type { ReactNode } from 'react'
import type { TaskView } from '../../shared/bridge'
import { strings } from '../../shared/strings'
import type { TaskPhase } from '../taskPhase'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { clockLabel } from './TaskFacts'

const SESSION_CHARS = 8 // enough to tell sessions apart; the terminal shows it whole

interface Props {
  task: TaskView
  phase: TaskPhase
  name: string // who works on it: its coding agent, or the app
  isConfirming: boolean
  onConfirming: (isConfirming: boolean) => void
  onStop: () => void
  onFill: (text: string) => void // puts a message in the chat box for the user to finish and send
}

/** The live view's last line: when it stops at the latest and a way to stop it now, or how to go on once it is over. */
export function TaskFooter({ task, phase, name, isConfirming, onConfirming, onStop, onFill }: Props) {
  const words = strings().task.footer
  if (isConfirming)
    return (
      <Bar>
        <span className="min-w-0 flex-1 text-ink">{words.confirm(name)}</span>
        <Button onClick={() => onConfirming(false)}>{words.cancel}</Button>
        <button type="button" onClick={onStop} className="h-8 shrink-0 rounded-md bg-danger px-3.5 text-sm text-white">
          {words.stop}
        </button>
      </Bar>
    )
  const session = task.agent?.sessionId ? words.session(task.agent.sessionId.slice(0, SESSION_CHARS)) : null
  const line = (...parts: (string | null)[]) => (
    <span className="min-w-0 flex-1 truncate">{parts.filter(Boolean).join(' · ')}</span>
  )
  const goOn = session && <Button onClick={() => onFill(words.goOnText(task.title))}>{words.goOn}</Button>
  switch (phase) {
    case 'waiting':
    case 'running':
    case 'stalled':
      return (
        <Bar>
          {line(phase === 'waiting' ? words.waiting : task.deadline ? words.deadline(clockLabel(task.deadline)) : null)}
          <button
            type="button"
            onClick={() => onConfirming(true)}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface pr-3.5 pl-3 text-sm text-danger shadow-ring"
          >
            <Icon name="stop" size={14} />
            {words.stop}
          </button>
        </Bar>
      )
    case 'stopping':
      return <Bar>{line(words.stopping)}</Bar>
    case 'stopped':
    case 'interrupted':
    case 'failed':
      return (
        <Bar>
          {line(session)}
          {goOn}
        </Bar>
      )
    case 'done':
      return (
        <Bar>
          {line(words.delivered, session)}
          {goOn}
        </Bar>
      )
    default:
      return phase satisfies never
  }
}

const Bar = ({ children }: { children: ReactNode }) => (
  <footer className="flex min-h-[52px] shrink-0 items-center gap-2 border-t border-line px-4 py-2.5 text-sm text-muted">
    {children}
  </footer>
)
