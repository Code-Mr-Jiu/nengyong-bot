import { z } from 'zod'
import { actionText, type CliEvent, type CodingAgentCli, Content, option, textOf } from './codingAgentCli'

/** Pi, read through its json mode. It has no approvals: every tool it has runs. */
export const PI_CLI: CodingAgentCli = {
  id: 'pi',
  name: 'Pi',
  binary: 'pi',
  isPromptOnStdin: true,
  canSetEffort: true,
  args: ({ sessionId, model, effort }) => [
    '--print',
    '--mode',
    'json',
    ...(sessionId ? ['--session', sessionId] : []),
    ...option('--model', model),
    ...option('--thinking', effort),
  ],
  parse: parsePi,
}

/** Oh My Pi speaks Pi's json mode; its middle approval mode ends a headless turn at the first command, so it approves all. */
export const OMP_CLI: CodingAgentCli = {
  id: 'omp',
  name: 'Oh My Pi',
  binary: 'omp',
  isPromptOnStdin: false,
  canSetEffort: true,
  args: ({ sessionId, prompt, model, effort }) => [
    '-p',
    '--mode',
    'json',
    '--auto-approve',
    ...(sessionId ? ['--resume', sessionId] : []),
    ...option('--model', model),
    ...option('--thinking', effort),
    prompt,
  ],
  parse: parsePi,
}

const PiLine = z.discriminatedUnion('type', [
  z.object({ type: z.literal('session'), id: z.string() }),
  z.object({ type: z.literal('tool_execution_start'), toolName: z.string(), args: z.unknown().optional() }),
  z.object({
    type: z.literal('message_end'),
    message: z.object({
      role: z.string(),
      content: Content.optional(),
      stopReason: z.string().optional(),
      errorMessage: z.string().optional(),
    }),
  }),
])

function parsePi(line: unknown): CliEvent[] {
  const parsed = PiLine.safeParse(line)
  if (!parsed.success) return []
  const event = parsed.data
  switch (event.type) {
    case 'session':
      return [{ kind: 'session', id: event.id }]
    case 'tool_execution_start':
      return [{ kind: 'action', text: actionText(event.toolName, event.args) }]
    case 'message_end': {
      const { message } = event
      if (message.role !== 'assistant') return []
      if (message.stopReason === 'error' || message.stopReason === 'aborted')
        return [{ kind: 'error', message: message.errorMessage || message.stopReason }]
      return [{ kind: message.stopReason === 'stop' ? 'result' : 'reply', text: textOf(message.content) }]
    }
    default:
      return event satisfies never
  }
}
