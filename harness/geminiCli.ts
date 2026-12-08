import { z } from 'zod'
import { actionText, type CliEvent, type CodingAgentCli, option } from './codingAgentCli'

/**
 * Gemini CLI, read through its stream-json. It has no middle mode headless (auto_edit still denies every command), so it
 * approves all; an untrusted folder would force it back to asking, which --skip-trust prevents.
 */
export const GEMINI_CLI: CodingAgentCli = {
  id: 'gemini',
  name: 'Gemini CLI',
  binary: 'gemini',
  isPromptOnStdin: true,
  canSetEffort: false,
  args: ({ sessionId, model }) => [
    '--output-format',
    'stream-json',
    '--approval-mode',
    'yolo',
    '--skip-trust',
    ...(sessionId ? ['--resume', sessionId] : []),
    ...option('-m', model),
  ],
  parse: parseGemini,
}

const GeminiLine = z.discriminatedUnion('type', [
  z.object({ type: z.literal('init'), session_id: z.string() }),
  z.object({ type: z.literal('message'), role: z.string(), content: z.string(), delta: z.boolean().optional() }),
  z.object({ type: z.literal('tool_use'), tool_name: z.string(), parameters: z.unknown().optional() }),
  z.object({
    type: z.literal('result'),
    status: z.string(),
    error: z.object({ message: z.string() }).optional(),
  }),
])

function parseGemini(line: unknown): CliEvent[] {
  const parsed = GeminiLine.safeParse(line)
  if (!parsed.success) return []
  const event = parsed.data
  switch (event.type) {
    case 'init':
      return [{ kind: 'session', id: event.session_id }]
    case 'message':
      if (event.role !== 'assistant') return []
      return [{ kind: event.delta ? 'delta' : 'reply', text: event.content }]
    case 'tool_use':
      return [{ kind: 'action', text: actionText(event.tool_name, event.parameters) }]
    case 'result':
      return event.status === 'success' ? [] : [{ kind: 'error', message: event.error?.message || event.status }]
    default:
      return event satisfies never
  }
}
