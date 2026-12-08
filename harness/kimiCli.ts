import { z } from 'zod'
import { actionText, type CliEvent, type CodingAgentCli, Content, option, textOf } from './codingAgentCli'

/** Kimi Code, read through its stream-json. Print mode approves everything on its own; it has no middle mode headless. */
export const KIMI_CLI: CodingAgentCli = {
  id: 'kimi',
  name: 'Kimi Code',
  binary: 'kimi',
  isPromptOnStdin: false,
  canSetEffort: false,
  args: ({ sessionId, prompt, model }) => [
    '--output-format',
    'stream-json',
    ...(sessionId ? ['--session', sessionId] : []),
    ...option('-m', model),
    '-p',
    prompt,
  ],
  parse: parseKimi,
}

const ToolCall = z.object({ function: z.object({ name: z.string(), arguments: z.string().optional() }) })
const KimiLine = z.union([
  z.object({ role: z.literal('assistant'), content: Content.nullish(), tool_calls: z.array(ToolCall).optional() }),
  // its session id comes only in this last line
  z.object({ role: z.literal('meta'), type: z.literal('session.resume_hint'), session_id: z.string() }),
  z.object({ type: z.literal('error'), details: z.unknown().optional(), code: z.unknown().optional() }),
])

function parseKimi(line: unknown): CliEvent[] {
  const parsed = KimiLine.safeParse(line)
  if (!parsed.success) return []
  const event = parsed.data
  if ('session_id' in event) return [{ kind: 'session', id: event.session_id }]
  if (!('role' in event)) return [{ kind: 'error', message: JSON.stringify(event.details ?? event.code ?? 'error') }]
  const calls = event.tool_calls ?? []
  if (calls.length === 0) return [{ kind: 'reply', text: textOf(event.content) }]
  return calls.map(({ function: called }) => ({
    kind: 'action',
    text: actionText(called.name, jsonOf(called.arguments)),
  }))
}

function jsonOf(text: string | undefined): unknown {
  try {
    return JSON.parse(text ?? '')
  } catch {
    return undefined // arguments that are not JSON only cost the status line its detail
  }
}
