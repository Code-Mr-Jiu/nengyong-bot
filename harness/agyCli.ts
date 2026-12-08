import { z } from 'zod'
import { type CliEvent, type CodingAgentCli, option } from './codingAgentCli'

/** Antigravity, read through its stream-json; `auto` approves edits in the workspace and sandboxes its commands. */
export const AGY_CLI: CodingAgentCli = {
  id: 'agy',
  name: 'Antigravity',
  binary: 'agy',
  isPromptOnStdin: false,
  canSetEffort: true,
  // print mode takes its workspace from --add-dir, not from the directory it runs in; --print takes the prompt last
  args: ({ sessionId, prompt, cwd, model, effort }) => [
    '--output-format',
    'stream-json',
    '--disable-slash-commands',
    '--mode',
    'auto',
    '--add-dir',
    cwd,
    ...(sessionId ? ['--conversation', sessionId] : []),
    ...option('--model', model),
    ...option('--effort', effort),
    '--print',
    prompt,
  ],
  parse: parseAgy,
}

const AgyLine = z.discriminatedUnion('event', [
  z.object({ event: z.literal('init'), conversation_id: z.string() }),
  z.object({ event: z.literal('step_update'), step_update: z.object({ tool_name: z.string().optional() }) }),
  z.object({
    event: z.literal('result'),
    result: z.object({
      conversation_id: z.string().optional(),
      status: z.string(),
      response: z.string().optional(),
      error: z.string().optional(),
    }),
  }),
])

function parseAgy(line: unknown): CliEvent[] {
  const parsed = AgyLine.safeParse(line)
  if (!parsed.success) return []
  const event = parsed.data
  switch (event.event) {
    case 'init':
      return [{ kind: 'session', id: event.conversation_id }]
    case 'step_update':
      return event.step_update.tool_name ? [{ kind: 'action', text: event.step_update.tool_name }] : []
    case 'result': {
      const { result } = event
      const session: CliEvent[] = result.conversation_id ? [{ kind: 'session', id: result.conversation_id }] : []
      if (result.status !== 'SUCCESS') return [...session, { kind: 'error', message: result.error || result.status }]
      return [...session, { kind: 'result', text: result.response ?? '' }]
    }
    default:
      return event satisfies never
  }
}
