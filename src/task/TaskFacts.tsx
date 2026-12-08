import type { ReactNode } from 'react'
import type { TaskView } from '../../shared/bridge'
import { locale } from '../../shared/language'
import { strings } from '../../shared/strings'
import type { TaskProcess } from '../../shared/taskProcess'
import { TIMEZONE } from '../../shared/timezone'
import { durationLabel, isGoing, nowText, QUIET_AFTER_MS, silenceOf, type TaskPhase, tookOf } from '../taskPhase'
import { Button } from '../ui/Button'
import { PhaseDot } from './PhaseDot'

const JUST_NOW_MS = 5000

interface Props {
  task: TaskView
  process: TaskProcess | undefined
  phase: TaskPhase
  now: number
  runningLimit: number
  onWait: () => void // the user would rather wait a while before it is called stuck again
  onStop: () => void
}

/** Whether a task is alive and how far it got: where it stands, for how long, its steps, and a call once it is silent. */
export function TaskFacts({ task, process, phase, now, runningLimit, onWait, onStop }: Props) {
  const words = strings().task
  const steps = (process?.steps.length ?? 0) + (process?.dropped ?? 0)
  return (
    <>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <Fact label={words.facts.status}>
          <PhaseDot phase={phase} />
          {words.phase[phase]}
        </Fact>
        <Fact label={isGoing(phase) || phase === 'waiting' ? words.facts.running : words.facts.took}>
          {durationLabel(tookOf(task, now))}
        </Fact>
        <Fact label={words.facts.steps}>{steps}</Fact>
      </dl>
      <div
        data-track={trackOf(phase, silenceOf(task, now))}
        className="mt-3 h-0.5 rounded-full bg-line data-[track=done]:bg-working data-[track=failed]:bg-danger data-[track=live]:animate-pulse data-[track=live]:bg-working data-[track=warn]:bg-warning"
      />
      {phase === 'stalled' ? (
        <StallCallout task={task} process={process} now={now} onWait={onWait} onStop={onStop} />
      ) : (
        <Caption task={task} process={process} phase={phase} now={now} runningLimit={runningLimit} />
      )}
    </>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="flex items-center gap-1.5 text-md font-semibold text-ink tabular-nums">{children}</dd>
    </div>
  )
}

// a line that moves while output comes, rests once it is quiet a while, and turns amber once it is called stuck
function trackOf(phase: TaskPhase, silence: number) {
  switch (phase) {
    case 'running':
      return silence < QUIET_AFTER_MS ? 'live' : 'quiet'
    case 'stalled':
      return 'warn'
    case 'done':
      return 'done'
    case 'failed':
      return 'failed'
    default:
      return 'off'
  }
}

function Caption({ task, process, phase, now, runningLimit }: Omit<Props, 'onWait' | 'onStop'>) {
  const words = strings().task.caption
  const agent = task.agent?.name
  const text = (() => {
    switch (phase) {
      case 'running':
        return null
      case 'waiting':
        return words.waiting(runningLimit)
      case 'stopping':
        return words.stopping(agent ?? strings().task.self)
      case 'stopped':
        return agent ? words.stopped(agent) : words.stoppedSelf
      case 'interrupted':
        return words.interrupted
      case 'done':
        return words.done(clockLabel(task.endedAt ?? now))
      case 'failed':
        return task.failureReason ?? ''
      case 'stalled':
        return null
      default:
        return phase satisfies never
    }
  })()
  if (text !== null)
    return (
      <p data-phase={phase} className="mt-2 line-clamp-3 text-xs text-muted data-[phase=failed]:text-danger">
        {text}
      </p>
    )
  return (
    <p className="mt-2 flex justify-between gap-3 text-xs text-muted">
      <span className="truncate">{nowText(task, process, phase, now)}</span>
      <span className="shrink-0 tabular-nums">{freshLabel(silenceOf(task, now))}</span>
    </p>
  )
}

interface StallProps {
  task: TaskView
  process: TaskProcess | undefined
  now: number
  onWait: () => void
  onStop: () => void
}

function StallCallout({ task, process, now, onWait, onStop }: StallProps) {
  const words = strings().task.stall
  const silence = Math.floor(silenceOf(task, now) / 1000)
  const isThinking = process?.steps.at(-1)?.kind === 'thinking'
  return (
    <div role="alert" className="mt-3 rounded-lg bg-warning/10 p-3">
      <p className="text-sm font-semibold text-ink tabular-nums">
        {words.silentFor(Math.floor(silence / 60), silence % 60)}
      </p>
      <p className="mt-1 text-xs text-soft">{isThinking ? words.thinking : words.working}</p>
      <div className="mt-2.5 flex gap-2">
        <Button onClick={onWait}>{words.wait}</Button>
        <Button onClick={onStop} className="text-danger">
          {words.stop}
        </Button>
      </div>
    </div>
  )
}

/** "刚刚有输出", "12 秒没有输出", "2 分 05 秒没有输出". */
export function freshLabel(silence: number): string {
  const words = strings().task.fresh
  if (silence < JUST_NOW_MS) return words.justNow
  const seconds = Math.floor(silence / 1000)
  if (seconds < 60) return words.seconds(seconds)
  return words.minutes(Math.floor(seconds / 60), seconds % 60)
}

/** "21:49", on the app's clock. */
export const clockLabel = (at: number) =>
  new Date(at).toLocaleTimeString(locale(), { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', hour12: false })
