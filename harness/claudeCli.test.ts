import { expect, it } from 'vitest'
import { CLAUDE_CLI, CODEBUDDY_CLI } from './claudeCli'

const RUN = { prompt: '修个 bug', sessionId: null, cwd: '/repo' }

it('runs Claude Code in auto mode with the prompt on stdin, and resumes a session by id', () => {
  expect(CLAUDE_CLI.args(RUN)).toEqual([
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--permission-mode',
    'auto',
  ])
  expect(CLAUDE_CLI.args({ ...RUN, sessionId: 's-1' }).slice(-2)).toEqual(['--resume', 's-1'])
  expect(CLAUDE_CLI.isPromptOnStdin).toBe(true)
})

it('chooses the model and effort of Claude Code and CodeBuddy when asked', () => {
  const run = { ...RUN, model: 'opus', effort: 'xhigh' as const }
  expect(CLAUDE_CLI.args(run).slice(-4)).toEqual(['--model', 'opus', '--effort', 'xhigh'])
  expect(CODEBUDDY_CLI.args(run).slice(-4)).toEqual(['--model', 'opus', '--effort', 'xhigh'])
})

it('reads the session, the tool calls and the final answer from its stream-json', () => {
  const lines = [
    { type: 'system', subtype: 'init', session_id: 's-1', permissionMode: 'auto' },
    {
      type: 'assistant',
      message: {
        content: [
          { type: 'text', text: '先看看' },
          { type: 'tool_use', name: 'Edit', input: { file_path: '/repo/src/a.ts' } },
        ],
      },
    },
    {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: '改好了',
      session_id: 's-1',
      permission_denials: [],
    },
  ]
  expect(lines.flatMap(CLAUDE_CLI.parse)).toEqual([
    { kind: 'session', id: 's-1' },
    { kind: 'reply', text: '先看看' },
    { kind: 'action', text: 'Edit a.ts' },
    { kind: 'session', id: 's-1' },
    { kind: 'result', text: '改好了' },
  ])
})

it('reads the model it runs on, and how far it has thought while it writes nothing', () => {
  const lines = [
    { type: 'system', subtype: 'init', session_id: 's-1', model: 'claude-fable-5-2' },
    { type: 'system', subtype: 'thinking_tokens', estimated_tokens: 1200, estimated_tokens_delta: 400 },
    { type: 'system', subtype: 'hook_started', hook_name: 'SessionStart' },
  ]
  expect(lines.flatMap(CLAUDE_CLI.parse)).toEqual([
    { kind: 'session', id: 's-1', model: 'claude-fable-5-2' },
    { kind: 'thinking', tokens: 1200 },
  ])
})

it('adds the actions its permissions blocked to the answer', () => {
  const [, result] = CLAUDE_CLI.parse({
    type: 'result',
    subtype: 'success',
    result: '没跑成测试',
    session_id: 's-1',
    permission_denials: [{ tool_name: 'Bash', tool_use_id: 't', tool_input: { command: 'npm test' } }],
  })
  expect(result).toEqual({ kind: 'result', text: '没跑成测试\n\n（这些操作被权限拦下了，没有做：Bash npm test）' })
})

it('reports a failed run as an error', () => {
  expect(CLAUDE_CLI.parse({ type: 'result', subtype: 'error_max_turns', is_error: true, session_id: 's-1' })).toEqual([
    { kind: 'session', id: 's-1' },
    { kind: 'error', message: 'error_max_turns' },
  ])
})

it('skips the empty result a resumed run prints before its real one', () => {
  expect(CLAUDE_CLI.parse({ type: 'result', subtype: 'success', result: '', num_turns: 0, session_id: 's-1' })).toEqual(
    [],
  )
})

it('reads a CodeBuddy error line, which comes with exit code 0, as an error', () => {
  expect(CODEBUDDY_CLI.parse({ type: 'error', error: 'No conversation found with session ID: x' })).toEqual([
    { kind: 'error', message: 'No conversation found with session ID: x' },
  ])
})

it('reads an error line that says nothing as no error', () => {
  expect(CODEBUDDY_CLI.parse({ type: 'error' })).toEqual([])
})

it('ignores lines it does not know', () => {
  expect(CLAUDE_CLI.parse({ type: 'rate_limit_event' })).toEqual([])
  expect(CLAUDE_CLI.parse({ type: 'system', subtype: 'hook_started' })).toEqual([])
})
