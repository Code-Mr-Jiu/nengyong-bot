import { expect, it } from 'vitest'
import { KIMI_CLI } from './kimiCli'

it('gives Kimi the prompt as the value of -p, after the session it resumes', () => {
  expect(KIMI_CLI.args({ prompt: '修 bug', sessionId: 'session_1', cwd: '/repo' })).toEqual([
    '--output-format',
    'stream-json',
    '--session',
    'session_1',
    '-p',
    '修 bug',
  ])
})

it('chooses the model of Kimi, keeping the prompt the value of -p, and sets no effort', () => {
  const run = { prompt: '修 bug', sessionId: null, cwd: '/repo', model: 'kimi-k3' }
  expect(KIMI_CLI.args(run).slice(-4)).toEqual(['-m', 'kimi-k3', '-p', '修 bug'])
  expect(KIMI_CLI.canSetEffort).toBe(false)
})

it('reads its tool calls, its last message and the session it names at the end', () => {
  const lines = [
    { role: 'meta', type: 'system.version', version: '2.5.2' },
    {
      role: 'assistant',
      content: '',
      tool_calls: [{ type: 'function', id: 'c', function: { name: 'ReadFile', arguments: '{"path":"/repo/a.ts"}' } }],
    },
    { role: 'tool', tool_call_id: 'c', content: '…' },
    { role: 'assistant', content: 'OK' },
    { role: 'meta', type: 'session.resume_hint', session_id: 'session_1', command: 'kimi -r session_1' },
  ]
  expect(lines.flatMap(KIMI_CLI.parse)).toEqual([
    { kind: 'action', text: 'ReadFile a.ts' },
    { kind: 'reply', text: 'OK' },
    { kind: 'session', id: 'session_1' },
  ])
})

it('reads an error line as an error', () => {
  expect(KIMI_CLI.parse({ type: 'error', code: 4, details: 'session busy' })).toEqual([
    { kind: 'error', message: '"session busy"' },
  ])
})
