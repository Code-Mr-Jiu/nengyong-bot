import { z } from 'zod'
import { actionText, type CliEvent, type CodingAgentCli, option } from './codingAgentCli'

/** Claude Code, read through its stream-json; `auto` lets a classifier approve or block each action. */
export const CLAUDE_CLI: CodingAgentCli = {
  id: 'claude',
  name: 'Claude Code',
  binary: 'claude',
  isPromptOnStdin: true,
  canSetEffort: true,
  args: ({ sessionId, model, effort }) => [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--permission-mode',
    'auto',
    ...option('--model', model),
    ...option('--effort', effort),
    ...(sessionId ? ['--resume', sessionId] : []),
  ],
  parse: parseClaude,
}

/** CodeBuddy speaks Claude Code's stream-json, and reports some failures as a line of its own with exit code 0. */
export const CODEBUDDY_CLI: CodingAgentCli = {
  id: 'codebuddy',
  name: 'CodeBuddy',
  binary: 'codebuddy',
  isPromptOnStdin: true,
  canSetEffort: true,
  args: ({ sessionId, model, effort }) => [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--permission-mode',
    'auto',
    ...option('--model', model),
    ...option('--effort', effort),
    ...(sessionId ? ['-r', sessionId] : []),
  ],
  parse: parseClaude,
}

const Denial = z.object({ tool_name: z.string(), tool_input: z.unknown().optional() })
const ClaudeLine = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('system'),
    subtype: z.string(),
    session_id: z.string().optional(),
    model: z.string().optional(),
    estimated_tokens: z.number().optional(),
  }),
  z.object({
    type: z.literal('assistant'),
    message: z.object({
      content: z.array(
        z.object({
          type: z.string(),
          text: z.string().optional(),
          name: z.string().optional(),
          input: z.unknown().optional(),
        }),
      ),
    }),
  }),
  z.object({
    type: z.literal('result'),
    subtype: z.string().optional(),
    is_error: z.boolean().optional(),
    result: z.string().optional(),
    session_id: z.string().optional(),
    num_turns: z.number().optional(),
    permission_denials: z.array(Denial).optional(),
  }),
  z.object({ type: z.literal('error'), error: z.unknown().optional() }),
])

function parseClaude(line: unknown): CliEvent[] {
  const parsed = ClaudeLine.safeParse(line)
  if (!parsed.success) return []
  const event = parsed.data
  switch (event.type) {
    case 'system':
      return systemEvents(event)
    case 'assistant':
      return event.message.content.flatMap((part): CliEvent[] => {
        if (part.type === 'tool_use' && part.name) return [{ kind: 'action', text: actionText(part.name, part.input) }]
        if (part.type === 'text' && part.text) return [{ kind: 'reply', text: part.text }]
        return []
      })
    case 'result':
      return resultEvents(event)
    case 'error':
      if (event.error === undefined) return []
      return [{ kind: 'error', message: typeof event.error === 'string' ? event.error : JSON.stringify(event.error) }]
    default:
      return event satisfies never
  }
}

// init names the session and the model; thinking_tokens comes every few seconds while it thinks
function systemEvents(event: Extract<z.infer<typeof ClaudeLine>, { type: 'system' }>): CliEvent[] {
  if (event.subtype === 'init' && event.session_id)
    return [{ kind: 'session', id: event.session_id, ...(event.model ? { model: event.model } : {}) }]
  if (event.subtype === 'thinking_tokens' && event.estimated_tokens !== undefined)
    return [{ kind: 'thinking', tokens: event.estimated_tokens }]
  return []
}

function resultEvents(event: Extract<z.infer<typeof ClaudeLine>, { type: 'result' }>): CliEvent[] {
  // a resumed run first ends the background work of the old one, in an empty result of no turns
  if (event.num_turns === 0 && !event.result) return []
  const session: CliEvent[] = event.session_id ? [{ kind: 'session', id: event.session_id }] : []
  if (event.is_error || event.subtype?.startsWith('error'))
    return [...session, { kind: 'error', message: event.result || event.subtype || 'error' }]
  const denied = (event.permission_denials ?? []).map(({ tool_name, tool_input }) => actionText(tool_name, tool_input))
  const note = denied.length ? `\n\n（这些操作被权限拦下了，没有做：${denied.join('；')}）` : ''
  return [...session, { kind: 'result', text: `${event.result ?? ''}${note}` }]
}
