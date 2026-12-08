import { expect, it } from 'vitest'
import { AGY_CLI } from './agyCli'

it('runs Antigravity in auto mode on the directory, with the prompt last', () => {
  expect(AGY_CLI.args({ prompt: '修 bug', sessionId: 'c-1', cwd: '/repo' })).toEqual([
    '--output-format',
    'stream-json',
    '--disable-slash-commands',
    '--mode',
    'auto',
    '--add-dir',
    '/repo',
    '--conversation',
    'c-1',
    '--print',
    '修 bug',
  ])
})

it('chooses the model and effort of Antigravity, keeping the prompt last', () => {
  const run = { prompt: '修 bug', sessionId: null, cwd: '/repo', model: 'gemini-3-pro', effort: 'high' as const }
  expect(AGY_CLI.args(run).slice(-6)).toEqual(['--model', 'gemini-3-pro', '--effort', 'high', '--print', '修 bug'])
})

it('reads the conversation, its tools and the response of its result', () => {
  const lines = [
    { event: 'init', conversation_id: 'c-1', init: { cwd: '/repo' } },
    {
      event: 'step_update',
      step_update: { step_index: 1, state: 'ACTIVE', step_type: 'agent_response', text_delta: 'O' },
    },
    { event: 'step_update', step_update: { step_index: 2, tool_name: 'run_command' } },
    { event: 'result', result: { conversation_id: 'c-1', status: 'SUCCESS', response: 'OK\n' } },
  ]
  expect(lines.flatMap(AGY_CLI.parse)).toEqual([
    { kind: 'session', id: 'c-1' },
    { kind: 'action', text: 'run_command' },
    { kind: 'session', id: 'c-1' },
    { kind: 'result', text: 'OK\n' },
  ])
})

it('reads a result that did not succeed as an error', () => {
  expect(AGY_CLI.parse({ event: 'result', result: { status: 'ERROR', error: 'conversation "x" not found' } })).toEqual([
    { kind: 'error', message: 'conversation "x" not found' },
  ])
})
