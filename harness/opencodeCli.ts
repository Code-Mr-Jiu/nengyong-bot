import { z } from 'zod'
import { actionText, type CliEvent, type CodingAgentCli, option } from './codingAgentCli'

/**
 * OpenCode, read through `opencode run --format json`. It has no middle mode headless, so it approves all; standalone, or
 * it would attach to the user's own running OpenCode and print nothing.
 */
export const OPENCODE_CLI: CodingAgentCli = {
  id: 'opencode',
  name: 'OpenCode',
  binary: 'opencode',
  isPromptOnStdin: true,
  canSetEffort: false,
  args: ({ sessionId, model }) => [
    'run',
    '--standalone',
    '--format',
    'json',
    '--auto',
    ...(sessionId ? ['--session', sessionId] : []),
    ...option('-m', model),
  ],
  parse: parseOpencode,
}

const OpencodeLine = z.object({
  type: z.string(),
  sessionID: z.string().optional(),
  part: z
    .object({
      text: z.string().optional(),
      tool: z.string().optional(),
      state: z.object({ input: z.unknown().optional() }).optional(),
    })
    .optional(),
  error: z.object({ message: z.string() }).optional(),
})

function parseOpencode(line: unknown): CliEvent[] {
  const parsed = OpencodeLine.safeParse(line)
  if (!parsed.success) return []
  const { type, sessionID, part, error } = parsed.data
  const session: CliEvent[] = sessionID ? [{ kind: 'session', id: sessionID }] : []
  if (type === 'text' && part?.text) return [...session, { kind: 'reply', text: part.text }]
  if (type === 'tool_use' && part?.tool)
    return [...session, { kind: 'action', text: actionText(part.tool, part.state?.input) }]
  if (type === 'error') return [...session, { kind: 'error', message: error?.message || 'error' }]
  return session
}
