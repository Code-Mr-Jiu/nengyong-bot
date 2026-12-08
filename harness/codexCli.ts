import path from 'node:path'
import { z } from 'zod'
import { type CliEvent, type CodingAgentCli, option } from './codingAgentCli'

// what --approve-for-me sets, which `exec resume` does not take: the workspace sandbox, with a reviewer model approving the rest
const AUTO_REVIEW = [
  '-c',
  'approvals_reviewer="auto_review"',
  '-c',
  'approval_policy="on-request"',
  '-c',
  'sandbox_mode="workspace-write"',
]

/** Codex, read through `codex exec --json`; the answer is its last message, it reports no result of its own. */
export const CODEX_CLI: CodingAgentCli = {
  id: 'codex',
  name: 'Codex',
  binary: 'codex',
  isPromptOnStdin: true,
  canSetEffort: true,
  args: ({ sessionId, model, effort }) => [
    'exec',
    ...(sessionId ? ['resume'] : []),
    '--json',
    '--skip-git-repo-check',
    ...AUTO_REVIEW,
    ...option('-m', model),
    ...(effort ? ['-c', `model_reasoning_effort="${effort}"`] : []),
    ...(sessionId ? [sessionId] : []),
    '-',
  ],
  parse: parseCodex,
}

const Item = z.discriminatedUnion('type', [
  z.object({ type: z.literal('agent_message'), text: z.string() }),
  z.object({ type: z.literal('command_execution'), command: z.string() }),
  z.object({ type: z.literal('file_change'), changes: z.array(z.object({ path: z.string() })) }),
  z.object({ type: z.literal('mcp_tool_call'), server: z.string(), tool: z.string() }),
  z.object({ type: z.literal('web_search'), query: z.string() }),
])
const CodexLine = z.discriminatedUnion('type', [
  z.object({ type: z.literal('thread.started'), thread_id: z.string() }),
  z.object({ type: z.literal('item.started'), item: z.unknown().optional() }),
  z.object({ type: z.literal('item.completed'), item: z.unknown().optional() }),
  z.object({ type: z.literal('turn.failed'), error: z.object({ message: z.string() }) }),
])

function parseCodex(line: unknown): CliEvent[] {
  const parsed = CodexLine.safeParse(line)
  if (!parsed.success) return []
  const event = parsed.data
  switch (event.type) {
    case 'thread.started':
      return [{ kind: 'session', id: event.thread_id }]
    case 'item.started':
    case 'item.completed': {
      const item = Item.safeParse(event.item)
      return item.success ? itemEvents(item.data, event.type === 'item.completed') : []
    }
    case 'turn.failed':
      return [{ kind: 'error', message: event.error.message }]
    default:
      return event satisfies never
  }
}

// it runs every command through the user's shell: /bin/zsh -lc 'npm test'
const SHELL_WRAPPER = /^\S*\b(?:ba|z)?sh -l?c (['"])(.*)\1$/s

// a command and a tool call show when they start; a message and a file change only arrive done
function itemEvents(item: z.infer<typeof Item>, isDone: boolean): CliEvent[] {
  switch (item.type) {
    case 'agent_message':
      return isDone ? [{ kind: 'reply', text: item.text }] : []
    case 'command_execution':
      return isDone ? [] : [{ kind: 'action', text: item.command.replace(SHELL_WRAPPER, '$2') }]
    case 'file_change':
      return isDone ? item.changes.map((change) => ({ kind: 'action', text: path.basename(change.path) })) : []
    case 'mcp_tool_call':
      return isDone ? [] : [{ kind: 'action', text: `${item.server}__${item.tool}` }]
    case 'web_search':
      return isDone ? [] : [{ kind: 'action', text: item.query }]
    default:
      return item satisfies never
  }
}
