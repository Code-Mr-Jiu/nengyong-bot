import { expect, it } from 'vitest'
import { GEMINI_CLI } from './geminiCli'

it('runs Gemini CLI approving everything in a folder it trusts, with the prompt on stdin', () => {
  expect(GEMINI_CLI.args({ prompt: '修 bug', sessionId: 'g-1', cwd: '/repo' })).toEqual([
    '--output-format',
    'stream-json',
    '--approval-mode',
    'yolo',
    '--skip-trust',
    '--resume',
    'g-1',
  ])
  expect(GEMINI_CLI.isPromptOnStdin).toBe(true)
})

it('chooses the model of Gemini CLI, and sets no effort', () => {
  expect(GEMINI_CLI.args({ prompt: '修 bug', sessionId: null, cwd: '/repo', model: 'gemini-3-pro' }).slice(-2)).toEqual(
    ['-m', 'gemini-3-pro'],
  )
  expect(GEMINI_CLI.canSetEffort).toBe(false)
})

it('puts its answer together from the pieces it writes after its last tool', () => {
  const lines = [
    { type: 'init', timestamp: 't', session_id: 'g-1', model: 'm' },
    { type: 'message', role: 'user', content: '修 bug' },
    { type: 'message', role: 'assistant', content: '先看', delta: true },
    { type: 'tool_use', tool_name: 'read_file', tool_id: 'x', parameters: { file_path: '/repo/a.ts' } },
    { type: 'tool_result', tool_id: 'x', status: 'success', output: '…' },
    { type: 'message', role: 'assistant', content: '改', delta: true },
    { type: 'message', role: 'assistant', content: '好了', delta: true },
    { type: 'result', status: 'success', stats: {} },
  ]
  expect(lines.flatMap(GEMINI_CLI.parse)).toEqual([
    { kind: 'session', id: 'g-1' },
    { kind: 'delta', text: '先看' },
    { kind: 'action', text: 'read_file a.ts' },
    { kind: 'delta', text: '改' },
    { kind: 'delta', text: '好了' },
  ])
})

it('reads a result that did not succeed as an error, and a warning as nothing', () => {
  expect(GEMINI_CLI.parse({ type: 'result', status: 'error', error: { type: 'x', message: 'quota' } })).toEqual([
    { kind: 'error', message: 'quota' },
  ])
  expect(GEMINI_CLI.parse({ type: 'error', severity: 'warning', message: 'slow' })).toEqual([])
})
