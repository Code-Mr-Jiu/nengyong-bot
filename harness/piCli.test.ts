import { expect, it } from 'vitest'
import { OMP_CLI, PI_CLI } from './piCli'

const RUN = { prompt: '修个 bug', sessionId: null, cwd: '/repo' }

it('runs pi in json mode with the prompt on stdin, and resumes a session by id', () => {
  expect(PI_CLI.args({ ...RUN, sessionId: 'p-1' })).toEqual(['--print', '--mode', 'json', '--session', 'p-1'])
  expect(PI_CLI.isPromptOnStdin).toBe(true)
})

it('chooses the model and thinking level of pi and Oh My Pi, keeping the prompt of Oh My Pi last', () => {
  const run = { ...RUN, model: 'sonnet', effort: 'high' as const }
  expect(PI_CLI.args(run).slice(-4)).toEqual(['--model', 'sonnet', '--thinking', 'high'])
  expect(OMP_CLI.args(run).slice(-5)).toEqual(['--model', 'sonnet', '--thinking', 'high', '修个 bug'])
})

it('gives Oh My Pi the prompt last, approving everything', () => {
  expect(OMP_CLI.args(RUN).at(-1)).toBe('修个 bug')
  expect(OMP_CLI.args(RUN)).toContain('--auto-approve')
})

it('reads the session, the tools it starts and the message it stops on', () => {
  const lines = [
    { type: 'session', version: 3, id: 'p-1', cwd: '/repo' },
    { type: 'message_end', message: { role: 'user', content: [{ type: 'text', text: '修个 bug' }] } },
    { type: 'tool_execution_start', toolCallId: 'c', toolName: 'bash', args: { command: 'ls -la' } },
    {
      type: 'message_end',
      message: { role: 'assistant', content: [{ type: 'text', text: '看一下' }], stopReason: 'toolUse' },
    },
    {
      type: 'message_end',
      message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }], stopReason: 'stop' },
    },
    { type: 'agent_settled', aborted: false },
  ]
  expect(lines.flatMap(PI_CLI.parse)).toEqual([
    { kind: 'session', id: 'p-1' },
    { kind: 'action', text: 'bash ls -la' },
    { kind: 'reply', text: '看一下' },
    { kind: 'result', text: 'OK' },
  ])
})

it('reads a message that ended in an error as an error', () => {
  expect(
    PI_CLI.parse({ type: 'message_end', message: { role: 'assistant', stopReason: 'error', errorMessage: '429' } }),
  ).toEqual([{ kind: 'error', message: '429' }])
})
