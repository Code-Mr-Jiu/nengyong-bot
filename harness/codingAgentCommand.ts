import type { CodingAgentCli } from './codingAgentCli'
import { CODING_AGENT_CLIS } from './codingAgentClis'

// words that run the command after them, with their own options: `caffeinate -i claude …`, `timeout 600 claude …`
const RUNS_NEXT = new Set([
  'time',
  'nohup',
  'exec',
  'env',
  'command',
  'sudo',
  'nice',
  'caffeinate',
  'timeout',
  'gtimeout',
  'do',
  'then',
  'else',
  'if',
  'while',
  'until',
  '!',
])
const OPTION_OR_DURATION = /^(-|\d+[smhd]?$)/
const SEPARATORS = /[;&|\n(){}`]/
const SUBSHELL = /\b(?:ba|z|da)?sh\s+-\w*c\s+(?:"([^"]*)"|'([^']*)')/g
// the subcommands that set one to work (codex exec, opencode run); the others (mcp, config, login…) manage its settings
const WORK_SUBCOMMANDS = new Set(['exec', 'e', 'review', 'resume', 'fork', 'run'])
const PRINTS_AND_EXITS = new Set(['--version', '-v', '-V', '--help', '-h'])

/**
 * The coding agent CLI a shell command sets to work, if any: by the program each part of it starts (`cd x && claude
 * -p …`), by name or path. Naming one (`grep claude`), asking its version or changing its settings is not that.
 */
export function codingAgentRunBy(command: string): CodingAgentCli | undefined {
  const text = withoutHeredocs(command)
  const programs = withoutQuotes(text)
    .split(SEPARATORS)
    .map((part) => commandOf(part.trim().split(/\s+/)))
    .filter(isWork)
    .map(([program]) => binaryOf(program))
  return (
    CODING_AGENT_CLIS.find(({ binary }) => programs.includes(binary)) ??
    [...text.matchAll(SUBSHELL)].map(([, double, single]) => codingAgentRunBy(double ?? single ?? '')).find(Boolean)
  )
}

// the text a heredoc feeds a program is no command; its first line, which may pipe into one, stays
const withoutHeredocs = (command: string) =>
  command.replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*\n)[\s\S]*?^\s*\3\s*$/gm, '$1')

// a quoted word as one word: `grep -E 'a|claude'` is not a pipe into claude, "/My Repo/claude" not two words
const withoutQuotes = (command: string) =>
  command.replace(/"[^"]*"|'[^']*'/g, (quoted) => quoted.replace(/[\s;&|(){}`]/g, '_'))

function commandOf(words: string[]): string[] {
  const [first, ...rest] = words
  if (first === undefined) return []
  if (/^\w+=/.test(first)) return commandOf(rest)
  if (!RUNS_NEXT.has(first)) return words
  const start = rest.findIndex((word) => !OPTION_OR_DURATION.test(word))
  return start === -1 ? [] : commandOf(rest.slice(start))
}

function isWork([, first, ...rest]: string[]): boolean {
  if (first === undefined) return true
  if (PRINTS_AND_EXITS.has(first) || rest.includes('--help')) return false
  return /^[a-z][\w-]*$/.test(first) ? WORK_SUBCOMMANDS.has(first) : true
}

function binaryOf(program: string | undefined): string | undefined {
  return program
    ?.replace(/["']/g, '')
    .split(/[\\/]/)
    .at(-1)
    ?.replace(/\.(exe|cmd|bat)$/i, '')
}
