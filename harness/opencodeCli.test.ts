import { expect, it } from 'vitest'
import { OPENCODE_CLI } from './opencodeCli'

it('runs opencode on its own, approving everything, with the prompt on stdin', () => {
  expect(OPENCODE_CLI.args({ prompt: '修 bug', sessionId: 'ses_1', cwd: '/repo' })).toEqual([
    'run',
    '--standalone',
    '--format',
    'json',
    '--auto',
    '--session',
    'ses_1',
  ])
  expect(OPENCODE_CLI.isPromptOnStdin).toBe(true)
})

it('chooses the model of opencode, and sets no effort', () => {
  const run = { prompt: '修 bug', sessionId: null, cwd: '/repo', model: 'anthropic/claude-opus-5-5' }
  expect(OPENCODE_CLI.args(run).slice(-2)).toEqual(['-m', 'anthropic/claude-opus-5-5'])
  expect(OPENCODE_CLI.canSetEffort).toBe(false)
})

it('reads the session of every line, its tools and the text it writes', () => {
  const lines = [
    { type: 'step_start', sessionID: 'ses_1', part: { type: 'step-start' } },
    {
      type: 'tool_use',
      sessionID: 'ses_1',
      part: { type: 'tool', tool: 'edit', state: { status: 'completed', input: { filePath: '/repo/a.ts' } } },
    },
    { type: 'text', sessionID: 'ses_1', part: { type: 'text', text: 'OK' } },
  ]
  expect(lines.flatMap(OPENCODE_CLI.parse)).toEqual([
    { kind: 'session', id: 'ses_1' },
    { kind: 'session', id: 'ses_1' },
    { kind: 'action', text: 'edit a.ts' },
    { kind: 'session', id: 'ses_1' },
    { kind: 'reply', text: 'OK' },
  ])
})

it('reads an error line as an error', () => {
  expect(
    OPENCODE_CLI.parse({
      type: 'error',
      sessionID: 'ses_1',
      error: { type: 'provider.auth', message: 'subscription ended' },
    }),
  ).toEqual([
    { kind: 'session', id: 'ses_1' },
    { kind: 'error', message: 'subscription ended' },
  ])
})
