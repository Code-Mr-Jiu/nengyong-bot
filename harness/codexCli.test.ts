import { expect, it } from 'vitest'
import { CODEX_CLI } from './codexCli'

const RUN = { prompt: '修个 bug', sessionId: null, cwd: '/repo' }
const AUTO_REVIEW = [
  '-c',
  'approvals_reviewer="auto_review"',
  '-c',
  'approval_policy="on-request"',
  '-c',
  'sandbox_mode="workspace-write"',
]

it('runs codex exec with a reviewer approving, reading the prompt from stdin', () => {
  expect(CODEX_CLI.args(RUN)).toEqual(['exec', '--json', '--skip-git-repo-check', ...AUTO_REVIEW, '-'])
})

it('chooses the model and reasoning effort, on a resumed thread too', () => {
  const run = { ...RUN, sessionId: 'th-1', model: 'gpt-5.5', effort: 'high' as const }
  expect(CODEX_CLI.args(run).slice(-6)).toEqual(['-m', 'gpt-5.5', '-c', 'model_reasoning_effort="high"', 'th-1', '-'])
})

it('resumes a thread by id, with the same approvals', () => {
  expect(CODEX_CLI.args({ ...RUN, sessionId: 'th-1' })).toEqual([
    'exec',
    'resume',
    '--json',
    '--skip-git-repo-check',
    ...AUTO_REVIEW,
    'th-1',
    '-',
  ])
})

it('reads the thread, its commands and file changes, and its messages', () => {
  const lines = [
    { type: 'thread.started', thread_id: 'th-1' },
    { type: 'turn.started' },
    { type: 'error', message: 'Reconnecting... 1/5' },
    {
      type: 'item.started',
      item: { id: 'i1', type: 'command_execution', command: "/bin/zsh -lc 'npm test'", status: 'in_progress' },
    },
    { type: 'item.completed', item: { id: 'i1', type: 'command_execution', command: 'npm test', exit_code: 0 } },
    {
      type: 'item.completed',
      item: { id: 'i2', type: 'file_change', changes: [{ path: '/repo/src/a.ts', kind: 'update' }] },
    },
    { type: 'item.completed', item: { id: 'i3', type: 'agent_message', text: '改好了' } },
    { type: 'turn.completed', usage: { input_tokens: 1 } },
  ]
  expect(lines.flatMap(CODEX_CLI.parse)).toEqual([
    { kind: 'session', id: 'th-1' },
    { kind: 'action', text: 'npm test' },
    { kind: 'action', text: 'a.ts' },
    { kind: 'reply', text: '改好了' },
  ])
})

it('reads a failed turn as an error', () => {
  expect(CODEX_CLI.parse({ type: 'turn.failed', error: { message: 'unexpected status 401' } })).toEqual([
    { kind: 'error', message: 'unexpected status 401' },
  ])
})
