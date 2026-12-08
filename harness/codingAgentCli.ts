import path from 'node:path'
import { z } from 'zod'

/** What one line of a coding agent's JSON output says, in the few kinds the runner cares about. */
export type CliEvent =
  | { kind: 'session'; id: string; model?: string } // model: when the CLI names it
  | { kind: 'thinking'; tokens: number } // how far it has thought into this reply, an estimate: alive while it writes nothing
  | { kind: 'action'; text: string } // a tool it called, for the task's status: "Edit a.ts"
  | { kind: 'reply'; text: string } // a whole message it wrote; the last one answers when no result comes
  | { kind: 'delta'; text: string } // a piece of the message it is writing
  | { kind: 'result'; text: string } // its final answer; clears the errors of attempts it retried before
  | { kind: 'error'; message: string }

/** How hard it thinks, in the levels every CLI that takes one shares. */
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof EFFORTS)[number]

interface CliRun {
  prompt: string
  sessionId: string | null
  cwd: string
  model?: string // its own default without one
  effort?: Effort // its own default without one; only where canSetEffort
}

/**
 * How to run one coding agent CLI headless: its arguments, and how to read a line of its JSON output. Each runs on the
 * most it approves on its own without asking: its `auto` where it has one, otherwise everything.
 */
export interface CodingAgentCli {
  id: string
  name: string
  binary: string
  isPromptOnStdin: boolean // false: the prompt is in the arguments
  canSetEffort: boolean // false: it has no option for how hard it thinks
  args: (run: CliRun) => string[]
  parse: (line: unknown) => CliEvent[]
}

/** An option and its value, or nothing when there is no value: `--model opus`. */
export const option = (name: string, value: string | undefined) => (value ? [name, value] : [])

const Input = z.record(z.string(), z.unknown())
const FILE_FIELDS = ['file_path', 'path', 'filePath']
const DETAIL_FIELDS = ['command', 'pattern', 'url', 'query']

/** "Edit a.ts", "Bash npm test": the tool, and the file, command or address it was given. */
export function actionText(tool: string, input: unknown): string {
  const target = actionTarget(input)
  return target === null ? tool : `${tool} ${target}`
}

/** The file (its name only), command or address a tool was given; null when its input names none. */
export function actionTarget(input: unknown): string | null {
  const fields = Input.safeParse(input)
  if (!fields.success) return null
  const pick = (names: string[]) => names.map((name) => fields.data[name]).find((value) => typeof value === 'string')
  const file = pick(FILE_FIELDS)
  if (typeof file === 'string') return path.basename(file)
  const detail = pick(DETAIL_FIELDS)
  return typeof detail === 'string' ? detail : null
}

/** A message's content as most CLIs write it: a string, or parts of which the text ones count. */
export const Content = z.union([z.string(), z.array(z.object({ type: z.string(), text: z.string().optional() }))])

export const textOf = (content: z.infer<typeof Content> | null | undefined) =>
  typeof content === 'string'
    ? content
    : (content ?? []).flatMap((part) => (part.type === 'text' && part.text ? [part.text] : [])).join('')
