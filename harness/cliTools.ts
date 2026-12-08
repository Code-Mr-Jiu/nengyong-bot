import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { CliToolView } from '../shared/bridge'
import type { CliToolId } from '../shared/connectors'
import { findBinary, versionOf } from './codingAgents'
import { rereadLoginShellEnv } from './loginShellEnv'
import { codingAgentEnv } from './runCodingAgent'

const ADDED_FILE = 'cli-tools.json'
const Added = z.object({ added: z.array(z.string()) })

/** A cli tool the app knows: the command tasks run with run_command, and the line of the task prompt that says how. */
interface CliTool {
  id: CliToolId
  name: string
  binary: string
  rule: string
}

/** Every cli tool of the directory, in its order. */
export const CLI_TOOLS: CliTool[] = [
  {
    id: 'ego-lite',
    name: 'ego lite',
    binary: 'ego-browser',
    rule: '- 开网页、点按钮、填表、截图、从网站上取数据这类浏览器的活，优先用 ego lite（用户日常用的浏览器）：先用 run_command 跑 `ego-browser skill`，读完它打印的用法再照着做，脚本用 `ego-browser nodejs` 跑。它用的是用户在 ego lite 里登录过的网站，用户能在旁边看着、随时接手；遇到登录、验证码，停下来在结论里写清要用户做什么。',
  },
]
const ToolId = z.enum(CLI_TOOLS.map(({ id }) => id))

interface Found {
  tool: CliTool
  path: string
}

/**
 * The cli tools on this computer (ego lite's ego-browser…), looked for at start and whenever the 连接器 page opens;
 * the prompt of every task gets the rule of each one the user added there.
 */
export function createCliTools({ home }: { home: string }) {
  const addedFile = path.join(home, ADDED_FILE)
  let added = loadAdded(addedFile)
  let search = findAll()
  search.catch((error: unknown) => console.error('could not look for cli tools:', error))

  async function view(): Promise<CliToolView[]> {
    // an installer adds its folder to PATH in the shell's profile: read it again to find what was just installed
    search = rereadLoginShellEnv().then(findAll)
    const list = await search
    const env = await codingAgentEnv()
    return Promise.all(
      CLI_TOOLS.map(async (tool): Promise<CliToolView> => {
        const match = list.find((item) => item.tool.id === tool.id)
        if (!match) return { kind: 'missing', id: tool.id, name: tool.name }
        return {
          kind: 'installed',
          id: tool.id,
          name: tool.name,
          version: await versionOf(match.path, env),
          path: match.path,
          isAdded: added.includes(tool.id),
        }
      }),
    )
  }

  return {
    view,
    /** Adds a cli tool to the ones tasks are told of, or takes it out. */
    setAdded(id: unknown, isAdding: unknown): Promise<CliToolView[]> {
      const tool = ToolId.parse(id)
      const rest = added.filter((other) => other !== tool)
      added = z.boolean().parse(isAdding) ? [...rest, tool] : rest
      fs.writeFileSync(addedFile, `${JSON.stringify({ added }, null, 2)}\n`)
      return view()
    },
    /** The rules of the added ones the search going on finds, for a task's prompt. */
    rules: async (): Promise<string[]> =>
      (await search).filter(({ tool }) => added.includes(tool.id)).map(({ tool }) => tool.rule),
  }
}

/** What tasks use; the 连接器 page reads `view` off the whole. */
export type CliTools = Pick<ReturnType<typeof createCliTools>, 'rules'>

function loadAdded(file: string): string[] {
  if (!fs.existsSync(file)) return []
  try {
    return Added.parse(JSON.parse(fs.readFileSync(file, 'utf8'))).added
  } catch (error) {
    console.error(`${file} unreadable, starting with no cli tools:`, error)
    return []
  }
}

async function findAll(): Promise<Found[]> {
  const searchPath = (await codingAgentEnv()).PATH ?? ''
  return CLI_TOOLS.flatMap((tool) => {
    const file = findBinary(tool.binary, searchPath)
    return file ? [{ tool, path: file }] : []
  })
}
