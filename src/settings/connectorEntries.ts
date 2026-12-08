import type { CodingAgentView, McpServerView } from '../../shared/bridge'
import { CONNECTORS, type Connector } from '../../shared/connectors'
import type { Connectors, ProgramKind } from './useConnectors'

type InstalledProgram = Extract<CodingAgentView, { kind: 'installed' }>
type Lists = Pick<Connectors, 'agents' | 'tools' | 'mcp'>

/** One added connector: a coding agent or cli tool the user added, or a configured MCP server, named as the directory names it. */
export type ConnectorEntry =
  | { kind: ProgramKind; key: string; id: string; name: string; program: InstalledProgram }
  | { kind: 'mcp'; key: string; id: string; name: string; server: McpServerView }

export function entriesOf({ agents, tools, mcp }: Lists): ConnectorEntry[] {
  const programs = (kind: ProgramKind, list: CodingAgentView[] | null) =>
    (list ?? []).flatMap((program): ConnectorEntry[] =>
      program.kind === 'installed' && program.isAdded
        ? [{ kind, key: `${kind}:${program.id}`, id: program.id, name: program.name, program }]
        : [],
    )
  return [
    ...programs('cli', agents),
    ...programs('cliTool', tools),
    ...(mcp?.servers ?? []).map((server): ConnectorEntry => {
      const name = connectorOf(server.name)?.name ?? server.name
      return { kind: 'mcp', key: `mcp:${server.name}`, id: server.name, name, server }
    }),
  ]
}

/** The programs of a kind on this computer the user has not added. */
export const foundPrograms = (list: CodingAgentView[] | null) =>
  (list ?? []).flatMap((program) => (program.kind === 'installed' && !program.isAdded ? [program] : []))

export const connectorOf = (id: string): Connector | undefined => CONNECTORS.find((connector) => connector.id === id)

export const statusOf = (entry: ConnectorEntry) => (entry.kind === 'mcp' ? entry.server.kind : 'ready')

/** The key of the entry a connector of the directory becomes once added. */
export const keyOf = (connector: Connector) => `${connector.kind}:${connector.id}`

export const isAdded = (connector: Connector, lists: Lists) =>
  entriesOf(lists).some((entry) => entry.key === keyOf(connector))
