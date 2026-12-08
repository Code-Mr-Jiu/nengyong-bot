import type { ReactNode } from 'react'
import type { TaskView } from '../../shared/bridge'
import { strings } from '../../shared/strings'
import type { TaskProcess, TaskStep } from '../../shared/taskProcess'
import { durationLabel, isGoing, silenceOf, type TaskPhase, tokensLabel } from '../taskPhase'
import { Icon, type IconName } from '../ui/Icon'
import { freshLabel } from './TaskFacts'

interface Props {
  task: TaskView
  process: TaskProcess | undefined
  phase: TaskPhase
  now: number
  model: string | null // what the bot itself runs it on
  runningLimit: number
}

// a tool not listed shows as a plug: an MCP service's
const TOOL_ICON: Record<string, IconName> = {
  read_file: 'file',
  write_file: 'pencil',
  edit_file: 'pencil',
  list_files: 'folder',
  run_command: 'terminal',
  run_coding_agent: 'terminal',
  fetch_url: 'doc',
  web_search: 'search',
  search_history: 'clock',
  read_history: 'clock',
  use_skill: 'skill',
  save_app: 'cube',
  update_app_data: 'cube',
}

/** What a task did, step by step, from its start to how it ended; the step it is on turns. */
export function TaskSteps({ task, process, phase, now, model, runningLimit }: Props) {
  const words = strings().task.steps
  if (phase === 'waiting') return <p className="px-1 py-2 text-sm text-muted">{words.waiting(runningLimit)}</p>
  const start = task.startedAt ?? task.createdAt
  const steps = process?.steps ?? []
  return (
    <ol aria-label={strings().task.views.steps}>
      {process && process.dropped > 0 && (
        <li className="px-1 pb-1 text-xs text-muted">{words.dropped(process.dropped)}</li>
      )}
      <Step icon="chevron" main={words.start} sub={model && words.startWith(model)} at={0} />
      {steps.map((step, index) => (
        <StepItem
          key={(process?.dropped ?? 0) + index}
          step={step}
          task={task}
          isOn={isGoing(phase) && index === steps.length - 1}
          phase={phase}
          now={now}
          at={step.at - start}
        />
      ))}
      <EndStep task={task} phase={phase} at={(task.endedAt ?? now) - start} />
    </ol>
  )
}

interface StepItemProps {
  step: TaskStep
  task: TaskView
  isOn: boolean // the step it is on now: its last while it runs
  phase: TaskPhase
  now: number
  at: number // since the task began
}

function StepItem({ step, task, isOn, phase, now, at }: StepItemProps) {
  const words = strings().task.steps
  const spin = isOn ? (phase === 'stalled' ? 'stalled' : 'on') : null
  switch (step.kind) {
    case 'tool': {
      if (step.tool === 'set_status') return <li className="py-1 pl-8 text-sm text-muted">{step.target}</li>
      if (step.tool === 'run_coding_agent') {
        const name = task.agent?.name ?? step.target ?? step.tool
        // cut short, it handed nothing back and its error is only that: the step that ends the task says why
        const isCut = phase === 'stopping' || phase === 'stopped' || phase === 'interrupted'
        const sub = step.endedAt === null || isCut ? null : (step.error ?? words.agentEnded(name))
        return (
          <Step
            icon={spin ?? 'terminal'}
            main={task.continues ? words.agentResume(name) : words.agentStart(name)}
            sub={sub}
            isFailed={step.error !== null}
            at={at}
          />
        )
      }
      const verb = strings().task.verb(step.tool) ?? step.tool
      const main = (
        <>
          {verb} {step.target && <Code>{step.target}</Code>}
        </>
      )
      return (
        <Step
          icon={spin ?? TOOL_ICON[step.tool] ?? 'plug'}
          main={main}
          sub={step.error}
          isFailed={step.error !== null}
          at={at}
        />
      )
    }
    case 'action':
      return <Step icon={spin ?? 'chevron'} main={<Code>{step.text}</Code>} at={at} />
    case 'say':
      return (
        <li className="my-1 ml-8 rounded-lg bg-surface px-3 py-1.5 text-sm whitespace-pre-wrap text-soft shadow-card">
          {step.text}
        </li>
      )
    case 'thinking':
      return <ThinkingStep step={step} task={task} spin={spin} now={now} at={at} />
    default:
      return step satisfies never
  }
}

interface ThinkingProps {
  step: Extract<TaskStep, { kind: 'thinking' }>
  task: TaskView
  spin: 'on' | 'stalled' | null
  now: number
  at: number
}

function ThinkingStep({ step, task, spin, now, at }: ThinkingProps) {
  const words = strings().task.steps
  const tokens = step.tokens === null ? null : words.tokens(tokensLabel(step.tokens))
  if (!spin)
    return (
      <Step icon="pulse" main={words.thought(durationLabel((step.endedAt ?? now) - step.at))} sub={tokens} at={at} />
    )
  const main = (
    <>
      <span className={spin === 'on' ? 'shimmer-text' : ''}>
        {spin === 'on' ? words.thinking : words.thinkingStalled}
      </span>
      {tokens && <span className="ml-1.5 rounded-sm bg-bubble px-1.5 font-mono text-xs text-soft">{tokens}</span>}
    </>
  )
  const sub = words.thinkingFor(durationLabel(now - step.at), freshLabel(silenceOf(task, now)))
  return <Step icon={spin} main={main} sub={sub} at={at} />
}

function EndStep({ task, phase, at }: { task: TaskView; phase: TaskPhase; at: number }) {
  const words = strings().task.steps
  const agent = task.agent?.name
  switch (phase) {
    case 'waiting':
    case 'running':
    case 'stalled':
      return null
    case 'done':
      return <Step icon="done" main={words.done} sub={words.delivered} at={at} />
    case 'failed':
      return <Step icon="failed" main={words.failed} sub={task.failureReason} isFailed at={at} />
    case 'stopping':
      return <Step icon="on" main={words.stopped} sub={words.stoppingAgent} at={at} />
    case 'stopped':
      return <Step icon="stop" main={words.stopped} sub={agent && words.stoppedAgent(agent)} at={at} />
    case 'interrupted':
      return <Step icon="stop" main={words.interrupted} at={at} />
    default:
      return phase satisfies never
  }
}

type StepIcon = IconName | 'on' | 'stalled' | 'done' | 'failed'

interface StepProps {
  icon: StepIcon
  main: ReactNode
  sub?: ReactNode
  isFailed?: boolean
  at: number // since the task began
}

function Step({ icon, main, sub, isFailed = false, at }: StepProps) {
  return (
    <li className="relative grid grid-cols-[22px_1fr_auto] gap-2.5 py-1.5 text-md leading-normal before:absolute before:top-[30px] before:-bottom-1.5 before:left-[10.5px] before:w-px before:bg-line last:before:hidden">
      <StepMark icon={icon} />
      <span className="min-w-0 break-words text-ink">
        {main}
        {sub && (
          <small data-failed={isFailed} className="block text-xs text-muted data-[failed=true]:text-danger">
            {sub}
          </small>
        )}
      </span>
      <time className="pt-0.5 text-xs text-muted tabular-nums">{durationLabel(Math.max(0, at))}</time>
    </li>
  )
}

function StepMark({ icon }: { icon: StepIcon }) {
  switch (icon) {
    case 'on':
    case 'stalled':
      return (
        <span className="grid size-[22px] place-items-center">
          <i
            data-stalled={icon === 'stalled'}
            className="size-3.5 rounded-full border-2 border-working border-t-transparent motion-safe:animate-spin data-[stalled=true]:animate-none data-[stalled=true]:border-warning data-[stalled=true]:border-t-transparent"
          />
        </span>
      )
    case 'done':
      return <Disc className="bg-working/15 text-working" icon="check" />
    case 'failed':
      return <Disc className="bg-danger/10 text-danger" icon="close" />
    case 'stop':
      return <Disc className="bg-hover text-ink" icon="stop" />
    default:
      return <Disc className="bg-bubble text-soft" icon={icon} />
  }
}

function Disc({ icon, className }: { icon: IconName; className: string }) {
  return (
    <span className={`grid size-[22px] place-items-center rounded-full ${className}`}>
      <Icon name={icon} size={13} />
    </span>
  )
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded-sm bg-bubble px-1 font-mono text-sm break-all">{children}</code>
)
