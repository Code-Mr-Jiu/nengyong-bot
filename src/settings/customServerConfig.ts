import { z } from 'zod'
import { strings } from '../../shared/strings'

export type CustomMode = 'json' | 'remote' | 'local'

/** What the user filled in on the custom connector page; each mode reads its own fields. */
export interface CustomFields {
  name: string
  url: string
  header: string // "Name: value"
  command: string // the program and its arguments, split at spaces
  env: string // NAME=value, one per line
  config: string // pasted in Claude Desktop's format
}

type Built = { kind: 'config'; config: string; names: string[] } | { kind: 'invalid'; message: string }

const Pasted = z.object({ mcpServers: z.record(z.string(), z.unknown()) })

/** The MCP config in Claude Desktop's format that the custom connector page adds, and the servers in it. */
export function customServerConfig(mode: CustomMode, fields: CustomFields): Built {
  const words = strings().connectors.custom
  const name = fields.name.trim()
  switch (mode) {
    case 'remote': {
      const url = fields.url.trim()
      if (!name || !url) return invalid(words.needsNameAndUrl)
      const header = fields.header.trim()
      if (!header) return built(name, { url })
      const [key, value] = splitAt(header, ':')
      return key ? built(name, { url, headers: { [key]: value } }) : invalid(words.badHeader)
    }
    case 'local': {
      const [command = '', ...args] = fields.command.trim().split(/\s+/)
      if (!name || !command) return invalid(words.needsNameAndCommand)
      const lines = fields.env
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
      const variables = lines.map((line) => splitAt(line, '='))
      const broken = lines.find((_, index) => !variables[index]?.[0])
      if (broken) return invalid(words.badEnv(broken))
      return built(name, { command, args, ...(lines.length > 0 ? { env: Object.fromEntries(variables) } : {}) })
    }
    case 'json': {
      const pasted = Pasted.safeParse(parsedOrNull(fields.config))
      // a config that is not even JSON goes through anyway, for the main process to say what is wrong with it
      return { kind: 'config', config: fields.config, names: pasted.success ? Object.keys(pasted.data.mcpServers) : [] }
    }
    default:
      return mode satisfies never
  }
}

const built = (name: string, server: object): Built => ({
  kind: 'config',
  config: JSON.stringify({ mcpServers: { [name]: server } }),
  names: [name],
})

const invalid = (message: string): Built => ({ kind: 'invalid', message })

// "" as the key when the separator is missing or leads
function splitAt(text: string, separator: string): [string, string] {
  const at = text.indexOf(separator)
  return at < 1 ? ['', text] : [text.slice(0, at).trim(), text.slice(at + 1).trim()]
}

function parsedOrNull(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null // not JSON: the main process says why when it is added
  }
}
