import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import type { CodingAgentView } from '../shared/bridge'
import type { CodingAgentCli } from './codingAgentCli'
import { CODING_AGENT_CLIS } from './codingAgentClis'
import { IS_WINDOWS } from './command'
import { rereadLoginShellEnv } from './loginShellEnv'
import {
  type CodingAgentOutcome,
  type CodingAgentRun,
  codingAgentEnv,
  isShim,
  launchOf,
  runCodingAgent,
} from './runCodingAgent'

const VERSION_TIMEOUT_MS = 10_000
const ADDED_FILE = 'coding-agents.json'
const Added = z.object({ added: z.array(z.string()) })
const AgentId = z.enum(CODING_AGENT_CLIS.map(({ id }) => id))

/** A coding agent CLI found on this computer, as prompts name it and run_coding_agent takes it. */
export interface CodingAgentName {
  id: string
  name: string
  canSetEffort: boolean
}

interface Found {
  cli: CodingAgentCli
  path: string
}

interface Options {
  home: string // where the ones the user added are kept
  isExistingUser: boolean // had the app before connectors: every agent found stays added, as it was used before
}

/**
 * The coding agent CLIs on this computer (Claude Code, Codex…), looked for at start and whenever the 连接器 page opens;
 * tasks get only the ones the user added there.
 */
export function createCodingAgents({ home, isExistingUser }: Options) {
  const addedFile = path.join(home, ADDED_FILE)
  let added = loadAdded(addedFile, isExistingUser)
  let installed: Found[] = []
  const sessionsInUse = new Set<string>() // the sessions a run is on now, across all tasks
  let search = track(findAll())

  function track(next: Promise<Found[]>): Promise<Found[]> {
    next.then(
      (list) => {
        installed = list
      },
      (error: unknown) => console.error('could not look for coding agents:', error),
    )
    return next
  }

  async function view(): Promise<CodingAgentView[]> {
    // an installer adds its folder to PATH in the shell's profile: read it again to find what was just installed
    search = track(rereadLoginShellEnv().then(findAll))
    const list = await search
    const env = await codingAgentEnv()
    return Promise.all(
      CODING_AGENT_CLIS.map(async (cli): Promise<CodingAgentView> => {
        const match = list.find((item) => item.cli.id === cli.id)
        if (!match) return { kind: 'missing', id: cli.id, name: cli.name }
        return {
          kind: 'installed',
          id: cli.id,
          name: cli.name,
          version: await versionOf(match.path, env),
          path: match.path,
          isAdded: added.includes(cli.id),
        }
      }),
    )
  }

  const isAdded = ({ cli }: Found) => added.includes(cli.id)

  async function run(input: CodingAgentRun): Promise<CodingAgentOutcome> {
    const list = (await search).filter(isAdded)
    const match = list.find((item) => item.cli.id === input.agentId)
    if (!match)
      throw new Error(
        `这台电脑上没有装 ${input.agentId}，或者用户没把它加进连接器，能用的是：${list.map(({ cli }) => cli.id).join('、') || '没有'}`,
      )
    if (input.sessionId && sessionsInUse.has(input.sessionId))
      throw new Error(
        `会话 ${input.sessionId} 正在另一个任务里用着，两个同时接着它，它的记录会乱。等那个任务结束再接着做，或者开一个新会话`,
      )
    const held = new Set<string>()
    const hold = (id: string) => {
      held.add(id)
      sessionsInUse.add(id)
    }
    if (input.sessionId) hold(input.sessionId)
    try {
      return await runCodingAgent(match.cli, match.path, {
        ...input,
        onEvent: (event) => {
          if (event.kind === 'session') hold(event.id)
          input.onEvent(event)
        },
      })
    } finally {
      for (const id of held) sessionsInUse.delete(id)
    }
  }

  return {
    view,
    run,
    /** Adds a coding agent to the ones tasks get, or takes it out. */
    setAdded(id: unknown, isAdding: unknown): Promise<CodingAgentView[]> {
      const agent = AgentId.parse(id)
      const rest = added.filter((other) => other !== agent)
      added = z.boolean().parse(isAdding) ? [...rest, agent] : rest
      writeAdded(addedFile, added)
      return view()
    },
    /** The added ones found when last looked, for the chat prompt, which cannot wait. */
    installed: (): CodingAgentName[] => installed.filter(isAdded).map(({ cli }) => nameOf(cli)),
    /** The added ones the search going on finds, for a task, which waits for it. */
    found: async (): Promise<CodingAgentName[]> => (await search).filter(isAdded).map(({ cli }) => nameOf(cli)),
  }
}

/** What tasks and prompts use; the 连接器 page reads `view` off the whole. */
export type CodingAgents = Pick<ReturnType<typeof createCodingAgents>, 'installed' | 'found' | 'run'>

const nameOf = ({ id, name, canSetEffort }: CodingAgentCli): CodingAgentName => ({ id, name, canSetEffort })

// written on first start, so a user who had the app before keeps every agent once the roster stops being empty
function loadAdded(file: string, isExistingUser: boolean): string[] {
  const fallback = isExistingUser ? CODING_AGENT_CLIS.map(({ id }) => id) : []
  if (!fs.existsSync(file)) {
    writeAdded(file, fallback)
    return fallback
  }
  try {
    return Added.parse(JSON.parse(fs.readFileSync(file, 'utf8'))).added
  } catch (error) {
    console.error(`${file} unreadable, starting with the default coding agents:`, error)
    return fallback
  }
}

function writeAdded(file: string, added: string[]) {
  fs.writeFileSync(file, `${JSON.stringify({ added }, null, 2)}\n`)
}

async function findAll(): Promise<Found[]> {
  const searchPath = (await codingAgentEnv()).PATH ?? ''
  return CODING_AGENT_CLIS.flatMap((cli) => {
    const file = findBinary(cli.binary, searchPath)
    // cmd.exe would mangle a prompt given as an argument to a .cmd: such a CLI cannot be run here
    if (!file || (isShim(file) && !cli.isPromptOnStdin)) return []
    return [{ cli, path: file }]
  })
}

export function findBinary(name: string, searchPath: string): string | undefined {
  const extensions = IS_WINDOWS ? ['.exe', '.cmd', '.bat'] : ['']
  for (const dir of searchPath.split(path.delimiter).filter(Boolean))
    for (const extension of extensions) {
      const file = path.join(dir, name + extension)
      if (isExecutable(file)) return file
    }
  return undefined
}

function isExecutable(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.X_OK)
    return fs.statSync(file).isFile()
  } catch {
    return false // not there, or not runnable: either way not this one
  }
}

export async function versionOf(file: string, env: NodeJS.ProcessEnv): Promise<string> {
  try {
    const launch = launchOf(file, ['--version'])
    const { stdout } = await promisify(execFile)(launch.command, launch.args, {
      timeout: VERSION_TIMEOUT_MS,
      env,
      shell: launch.shell,
      windowsHide: true,
    })
    return stdout.match(/\d+\.\d+[\w.+-]*/)?.[0] ?? ''
  } catch (error) {
    console.error(`could not read the version of ${file}:`, error)
    return ''
  }
}
