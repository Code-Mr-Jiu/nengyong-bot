import { Fragment, type ReactNode } from 'react'
import type { TaskView } from '../../shared/bridge'
import { strings } from '../../shared/strings'
import type { TaskAgent, TaskProcess, TaskStep } from '../../shared/taskProcess'
import { durationLabel, isGoing, silenceOf, type TaskPhase, taskPhase, tokensLabel } from '../taskPhase'
import { clockLabel } from './TaskFacts'

interface SessionRun {
  task: TaskView
  process: TaskProcess | undefined
}

interface Props {
  task: TaskView
  agent: TaskAgent
  process: TaskProcess | undefined
  phase: TaskPhase
  now: number
  earlier: SessionRun[] // the tasks before it in its coding agent session, oldest first
}

/** What its coding agent printed, the way a terminal would show it, after what it printed for the earlier tasks in its session: read only. */
export function TaskTerminal({ task, agent, process, phase, now, earlier }: Props) {
  return (
    <pre
      role="log"
      aria-label={strings().task.views.terminal}
      className="min-h-full rounded-lg bg-black px-3.5 py-3 font-mono text-xs leading-[1.7] break-all whitespace-pre-wrap text-white/80"
    >
      {earlier.map((run, index) => (
        <span key={run.task.id} className="opacity-50">
          {index > 0 && <GoOn task={run.task} />}
          <Run
            task={run.task}
            agent={run.task.agent ?? agent}
            process={run.process}
            phase={taskPhase(run.task, run.process, now)}
            now={now}
          />
        </span>
      ))}
      {earlier.length > 0 && <GoOn task={task} />}
      <Run task={task} agent={agent} process={process} phase={phase} now={now} />
    </pre>
  )
}

interface RunProps {
  task: TaskView
  agent: TaskAgent
  process: TaskProcess | undefined
  phase: TaskPhase
  now: number
}

// one task's turn in the session
function Run({ task, agent, process, phase, now }: RunProps) {
  const steps = process?.steps ?? []
  const lastIndex = steps.length - 1
  return (
    <>
      {steps.map((step, index) => (
        <Fragment key={(process?.dropped ?? 0) + index}>
          <Lines step={step} agent={agent} isLive={isGoing(phase) && index === lastIndex} now={now} />
          {endsAfter(steps, step.at, steps[index + 1]?.at ?? Number.POSITIVE_INFINITY).map((ended) => (
            <Line key={ended.at}>
              {ended.error ? <Warn>✗ {ended.error}</Warn> : <Ok>✓ {strings().task.terminal.ended}</Ok>}
            </Line>
          ))}
        </Fragment>
      ))}
      <Tail task={task} agent={agent} phase={phase} now={now} />
    </>
  )
}

// a coding agent's end prints after the last thing it did, not under the line that started it
const endsAfter = (steps: TaskStep[], from: number, until: number) =>
  steps.flatMap((step) =>
    step.kind === 'tool' &&
    step.tool === 'run_coding_agent' &&
    step.endedAt !== null &&
    step.endedAt >= from &&
    step.endedAt < until
      ? [step]
      : [],
  )

const GoOn = ({ task }: { task: TaskView }) => (
  <Line>
    <Dim>── {strings().task.terminal.goOn(clockLabel(task.startedAt ?? task.createdAt), task.title)} ──</Dim>
  </Line>
)

interface LinesProps {
  step: TaskStep
  agent: TaskAgent
  isLive: boolean // the last step of a task still at work
  now: number
}

function Lines({ step, agent, isLive, now }: LinesProps) {
  const words = strings().task.terminal
  switch (step.kind) {
    case 'tool': {
      if (step.tool !== 'run_coding_agent') return null
      return (
        <>
          <Line>
            <Dim>$</Dim> cd {agent.dir}
          </Line>
          <Line>
            <Dim>$</Dim> {agent.id}
          </Line>
          {agent.sessionId && (
            <Line>
              <Mark>●</Mark> {words.session(agent.sessionId)}
              {agent.model && ` · ${agent.model}`}
            </Line>
          )}
        </>
      )
    }
    case 'action':
      return (
        <Line>
          <Mark>⏺</Mark> <b className="font-semibold text-white">{step.text}</b>
        </Line>
      )
    case 'say':
      return step.isAgent ? (
        <Line>
          <Mark>⏺</Mark> {step.text}
        </Line>
      ) : null
    case 'thinking': {
      if (!step.isAgent) return null
      const tokens = tokensLabel(step.tokens ?? 0)
      if (isLive && step.endedAt === null)
        return (
          <Line>
            <Mark>✻</Mark> {words.thinking(tokens)}
          </Line>
        )
      return (
        <Line>
          <Dim>✻ {words.thought(durationLabel((step.endedAt ?? now) - step.at), tokens)}</Dim>
        </Line>
      )
    }
    default:
      return step satisfies never
  }
}

// how it stands at the bottom: silent a while, or stopped
function Tail({ task, agent, phase, now }: { task: TaskView; agent: TaskAgent; phase: TaskPhase; now: number }) {
  const words = strings().task
  switch (phase) {
    case 'stalled':
      return (
        <Line>
          <Warn>… {words.now.stalled(Math.floor(silenceOf(task, now) / 60_000))}</Warn>
        </Line>
      )
    case 'stopping':
      return (
        <Line>
          <Warn>^C</Warn> {words.steps.stoppingAgent}
        </Line>
      )
    case 'stopped':
      return (
        <>
          <Line>
            <Warn>^C</Warn>
          </Line>
          <Line>
            <Ok>✓</Ok> {words.steps.stoppedAgent(agent.name)}
          </Line>
        </>
      )
    default:
      return null
  }
}

// a newline, not a block: copied out of the terminal it reads as lines
const Line = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    {'\n'}
  </>
)
const Dim = ({ children }: { children: ReactNode }) => <span className="text-white/45">{children}</span>
const Mark = ({ children }: { children: ReactNode }) => <span className="text-series-2">{children}</span>
const Ok = ({ children }: { children: ReactNode }) => <span className="text-working">{children}</span>
const Warn = ({ children }: { children: ReactNode }) => <span className="text-warning">{children}</span>
