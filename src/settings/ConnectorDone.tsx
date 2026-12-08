import { strings } from '../../shared/strings'
import { PrimaryButton } from '../ui/Button'
import { IconButton } from '../ui/IconButton'
import { ConnectorLogo } from './ConnectorLogo'
import { entriesOf } from './connectorEntries'
import type { Connectors } from './useConnectors'

/** The last page of adding: what was added, and who can use it now. */
export function ConnectorDone({
  connectors,
  keys,
  onClose,
}: {
  connectors: Connectors
  keys: string[]
  onClose: () => void
}) {
  const words = strings().connectors
  const added = entriesOf(connectors).filter((entry) => keys.includes(entry.key))
  const servers = added.flatMap((entry) => (entry.kind === 'mcp' ? [entry.server] : []))
  const tools = servers.reduce((sum, server) => sum + (server.kind === 'ready' ? server.tools.length : 0), 0)
  const bots = [...new Set(servers.flatMap((server) => server.bots))]
  const [first] = added
  return (
    <div className="flex flex-col">
      <div className="flex justify-end pt-3 pr-3">
        <IconButton icon="close" label={words.directory.close} onClick={onClose} />
      </div>
      <div className="flex flex-col items-center px-8 pb-8 text-center">
        <div className="flex gap-2">
          {added.map((entry) => (
            <ConnectorLogo key={entry.key} id={entry.id} name={entry.name} size={56} />
          ))}
        </div>
        <h2 id="connector-dialog-title" className="mt-4 text-lg font-semibold">
          {added.length === 1 && first ? words.done.one(first.name) : words.done.many(added.length)}
        </h2>
        <p className="mt-1.5 max-w-[380px] text-sm text-balance text-muted">
          {first?.kind === 'cli'
            ? words.done.cli
            : first?.kind === 'cliTool'
              ? words.done.cliTool
              : words.done.mcp(tools, bots.length > 0 ? words.page.names(bots) : words.page.noBot)}
        </p>
      </div>
      <footer className="flex justify-end border-t border-line px-5 py-3">
        <PrimaryButton autoFocus onClick={onClose}>
          {words.done.finish}
        </PrimaryButton>
      </footer>
    </div>
  )
}
