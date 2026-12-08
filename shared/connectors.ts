/** What a connector lets a bot work with: the directory's filters. */
export type ConnectorCategory = 'code' | 'design' | 'docs' | 'web' | 'dev'
export const CONNECTOR_CATEGORIES: ConnectorCategory[] = ['code', 'design', 'docs', 'web', 'dev']

/** What a connector is: a coding agent CLI on this computer, a cli tool tasks run with run_command, or an MCP server. */
export type ConnectorKind = Connector['kind']

/** The tag a connector shows: a coding agent and a cli tool are both a command-line program. */
export type ConnectorTag = 'cli' | 'mcp'
export const tagOf = (kind: ConnectorKind): ConnectorTag => (kind === 'mcp' ? 'mcp' : 'cli')

/** How an MCP connector of the directory connects. */
type McpHow =
  | { kind: 'login'; url: string } // a remote server the user logs in to in the browser
  | { kind: 'token'; url: string; header: string; prefix: string } // a server given a token the user pastes
  | { kind: 'local'; command: string; args: string[] } // a server this computer runs
  | { kind: 'app'; url: string } // a server another app on this computer serves while it is open

type CliId = 'claude' | 'codex' | 'gemini' | 'opencode' | 'kimi' | 'codebuddy' | 'pi' | 'omp' | 'agy'
export type CliToolId = 'ego-lite'
type McpId =
  | 'ccgui'
  | 'figma'
  | 'canva'
  | 'notion'
  | 'linear'
  | 'playwright'
  | 'chrome-devtools'
  | 'github'
  | 'supabase'
  | 'sentry'
export type ConnectorId = CliId | CliToolId | McpId

/** A connector of the built-in directory: a coding agent, a cli tool (`CLI_TOOLS`), or an MCP server configured under its id. */
export type Connector =
  | { kind: 'cli'; id: CliId; category: 'code'; name: string }
  | { kind: 'cliTool'; id: CliToolId; category: ConnectorCategory; name: string; download: string }
  | McpConnector
interface McpConnector {
  kind: 'mcp'
  id: McpId
  category: ConnectorCategory
  name: string
  how: McpHow
}

const cli = (id: CliId, name: string): Connector => ({ kind: 'cli', id, category: 'code', name })

/** Every connector the directory offers, in its order; the coding agents carry the ids of `CODING_AGENT_CLIS`. */
export const CONNECTORS: Connector[] = [
  cli('claude', 'Claude Code'),
  cli('codex', 'Codex'),
  cli('gemini', 'Gemini CLI'),
  cli('opencode', 'OpenCode'),
  cli('kimi', 'Kimi Code'),
  cli('codebuddy', 'CodeBuddy'),
  cli('pi', 'Pi'),
  cli('omp', 'Oh My Pi'),
  cli('agy', 'Antigravity'),
  {
    id: 'ccgui',
    kind: 'mcp',
    category: 'code',
    name: 'CC GUI',
    how: { kind: 'token', url: 'http://127.0.0.1:14300/mcp', header: 'Authorization', prefix: 'Bearer ' },
  },
  {
    id: 'figma',
    kind: 'mcp',
    category: 'design',
    name: 'Figma',
    how: { kind: 'app', url: 'http://127.0.0.1:3845/mcp' },
  },
  {
    id: 'canva',
    kind: 'mcp',
    category: 'design',
    name: 'Canva',
    how: { kind: 'login', url: 'https://mcp.canva.com/mcp' },
  },
  {
    id: 'notion',
    kind: 'mcp',
    category: 'docs',
    name: 'Notion',
    how: { kind: 'login', url: 'https://mcp.notion.com/mcp' },
  },
  {
    id: 'linear',
    kind: 'mcp',
    category: 'docs',
    name: 'Linear',
    how: { kind: 'login', url: 'https://mcp.linear.app/mcp' },
  },
  {
    id: 'ego-lite',
    kind: 'cliTool',
    category: 'web',
    name: 'ego lite',
    download: 'https://lite.ego.app',
  },
  {
    id: 'playwright',
    kind: 'mcp',
    category: 'web',
    name: 'Playwright',
    how: { kind: 'local', command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
  },
  {
    id: 'chrome-devtools',
    kind: 'mcp',
    category: 'web',
    name: 'Chrome DevTools',
    how: { kind: 'local', command: 'npx', args: ['-y', 'chrome-devtools-mcp@latest'] },
  },
  {
    id: 'github',
    kind: 'mcp',
    category: 'dev',
    name: 'GitHub',
    how: { kind: 'token', url: 'https://api.githubcopilot.com/mcp/', header: 'Authorization', prefix: 'Bearer ' },
  },
  {
    id: 'supabase',
    kind: 'mcp',
    category: 'dev',
    name: 'Supabase',
    how: { kind: 'login', url: 'https://mcp.supabase.com/mcp' },
  },
  {
    id: 'sentry',
    kind: 'mcp',
    category: 'dev',
    name: 'Sentry',
    how: { kind: 'login', url: 'https://mcp.sentry.dev/mcp' },
  },
]

/** The MCP config, in Claude Desktop's format, that adds `connector` as the server named by its id. */
export function serverConfigOf(connector: McpConnector, token: string): string {
  const { how } = connector
  const server = (() => {
    switch (how.kind) {
      case 'login':
      case 'app':
        return { url: how.url }
      case 'token':
        return { url: how.url, headers: { [how.header]: `${how.prefix}${token.trim()}` } }
      case 'local':
        return { command: how.command, args: how.args }
      default:
        return how satisfies never
    }
  })()
  return JSON.stringify({ mcpServers: { [connector.id]: server } })
}
