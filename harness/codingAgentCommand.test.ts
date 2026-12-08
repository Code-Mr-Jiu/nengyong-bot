import { expect, it } from 'vitest'
import { codingAgentRunBy } from './codingAgentCommand'

const runBy = (commands: string[]) => commands.map((command) => codingAgentRunBy(command)?.id)

it('finds a coding agent a command sets to work, by name or path, after cd, time, timeout and variables', () => {
  const commands = [
    'claude -p "修 bug"',
    'claude "修 bug"',
    'claude',
    'cd /tmp && time /Users/me/.local/bin/claude -p --model opus --effort xhigh',
    'cd "/Users/me/My Repo" && "/Users/me/.local/bin/claude" -p --resume s-1',
    'cd /tmp && timeout 180 claude -p hi',
    'which claude; claude -p hi',
    'FOO=1 nohup claude -p hi > out.log 2>&1 &',
    '(cd repo && claude -p hi)',
  ]
  expect(runBy(commands)).toEqual(commands.map(() => 'claude'))
  expect(runBy(['codex exec --json -', 'C:\\Users\\me\\AppData\\Roaming\\npm\\codex.cmd exec -'])).toEqual([
    'codex',
    'codex',
  ])
})

it('finds one behind options of what runs it, shell keywords and sh -c', () => {
  const commands = [
    'caffeinate -i claude -p hi',
    'nice -n 10 claude -p hi',
    'timeout -k 10 600 claude -p hi',
    'env -i PATH=/x claude -p hi',
    'for f in a b; do claude -p "$f"; done',
    'if claude -p hi; then echo ok; fi',
    "bash -lc 'cd repo && claude -p hi'",
    'cat <<EOF | claude -p\n修个 bug\nEOF',
  ]
  expect(runBy(commands)).toEqual(commands.map(() => 'claude'))
})

it('lets through commands that only name a coding agent', () => {
  const commands = [
    'ps aux | grep -i claude | grep -v grep',
    'which claude',
    'ls ~/.claude && cat ~/.claude/settings.json',
    'echo claude',
    'npm install -g @anthropic-ai/claude-code',
    "ps -eo pid,command | grep -E 'zsh|node|claude' | grep -v grep",
    'echo "=== 是否有 claude; codex 在跑 ==="',
  ]
  expect(runBy(commands)).toEqual(commands.map(() => undefined))
})

it('lets through asking one its version or help, and the subcommands that manage its settings', () => {
  const commands = [
    'which claude; claude --version 2>&1 | head -3',
    'claude -v > v.txt',
    'claude --help 2>&1 | grep -n -A6 -E "model|effort"',
    'claude config get model',
    'claude mcp add github -- npx -y github-mcp',
    'codex login status',
    'codex exec --help',
    'opencode run --help | head -40',
  ]
  expect(runBy(commands)).toEqual(commands.map(() => undefined))
})

it('reads nothing in the text a heredoc feeds a program', () => {
  const commands = [
    "python3 - <<'EOF'\nfrom math import pi\nprint(pi)\nEOF",
    "cat > notes.md <<'EOF'\nclaude 和 codex 各有长处\nEOF\nls",
  ]
  expect(runBy(commands)).toEqual(commands.map(() => undefined))
})
