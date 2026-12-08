import { CONNECTOR_CATEGORIES, CONNECTORS, type Connector, type ConnectorCategory } from '../../shared/connectors'
import { strings } from '../../shared/strings'
import { Icon } from '../ui/Icon'
import { TextInput } from '../ui/TextInput'
import { ConnectorLogo } from './ConnectorLogo'
import { isAdded } from './connectorEntries'
import { KindTag } from './KindTag'
import { SheetHeader } from './SheetHeader'
import type { Connectors } from './useConnectors'

/** What the directory is narrowed to: kept while a connector's page is open, so going back lands where the user was. */
export interface DirectoryFilter {
  category: ConnectorCategory | 'all'
  query: string
}

interface Props {
  connectors: Connectors
  filter: DirectoryFilter
  onFilter: (filter: DirectoryFilter) => void
  onPick: (connector: Connector) => void
  onClose: () => void
}

/** The first page of adding a connector: every connector the app knows, by what it is for, searchable. */
export function ConnectorDirectory({ connectors, filter, onFilter, onPick, onClose }: Props) {
  const words = strings().connectors
  const query = filter.query.trim().toLowerCase()
  const shown = CONNECTORS.filter(
    (connector) =>
      (filter.category === 'all' || connector.category === filter.category) &&
      `${connector.name} ${words.items[connector.id].description}`.toLowerCase().includes(query),
  )
  const groups =
    filter.category === 'all' && !query
      ? CONNECTOR_CATEGORIES.map((category) => ({
          title: words.categories[category],
          items: shown.filter((connector) => connector.category === category),
        }))
      : [{ title: null, items: shown }]

  return (
    <div className="flex h-[min(640px,80vh)] flex-col">
      <SheetHeader titleId="connector-dialog-title" title={words.directory.title} onClose={onClose} />
      <p className="px-5 text-sm text-muted">{words.directory.intro}</p>
      <label className="relative mx-5 mt-3.5 block">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
          <Icon name="search" size={16} />
        </span>
        <TextInput
          type="search"
          aria-label={words.directory.search}
          placeholder={words.directory.search}
          value={filter.query}
          onChange={(event) => onFilter({ ...filter, query: event.target.value })}
          autoFocus
          className="h-9 w-full rounded-md pr-3 pl-9"
        />
      </label>
      <div role="group" aria-label={words.directory.categories} className="flex flex-wrap gap-1.5 px-5 pt-3">
        {(['all', ...CONNECTOR_CATEGORIES] as const).map((category) => (
          <button
            key={category}
            type="button"
            aria-pressed={filter.category === category}
            onClick={() => onFilter({ ...filter, category })}
            className="h-7 rounded-full border border-line px-3 text-sm text-soft aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas"
          >
            {words.categories[category]}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        {groups
          .filter((group) => group.items.length > 0)
          .map((group) => (
            <section key={group.title ?? 'all'}>
              {group.title && <h3 className="pt-4 pb-2 text-xs text-muted">{group.title}</h3>}
              <div className="grid grid-cols-2 gap-2 data-flat:pt-4" data-flat={group.title === null || undefined}>
                {group.items.map((connector) => (
                  <Card key={connector.id} connector={connector} connectors={connectors} onPick={onPick} />
                ))}
              </div>
            </section>
          ))}
        {shown.length === 0 && (
          <p className="pt-8 text-center text-sm text-muted">{words.directory.none(filter.query)}</p>
        )}
      </div>
    </div>
  )
}

function Card({
  connector,
  connectors,
  onPick,
}: {
  connector: Connector
  connectors: Connectors
  onPick: (connector: Connector) => void
}) {
  const words = strings().connectors
  const program =
    connector.kind === 'mcp' ? undefined : connectors.programs(connector.kind)?.find((one) => one.id === connector.id)
  const isConnected = isAdded(connector, connectors)
  const isMissing = program?.kind === 'missing'
  return (
    <button
      type="button"
      onClick={() => onPick(connector)}
      className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 text-left"
    >
      <span className="flex w-full items-center gap-2.5">
        <ConnectorLogo id={connector.id} name={connector.name} size={30} />
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="truncate text-md font-medium">{connector.name}</span>
          <KindTag kind={connector.kind} />
        </span>
        {isConnected && (
          <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted">
            <Icon name="check" size={12} />
            {words.directory.isAdded}
          </span>
        )}
        {isMissing && <span className="shrink-0 text-xs text-muted">{words.directory.missing}</span>}
      </span>
      <span className="line-clamp-2 text-xs text-muted">{words.items[connector.id].description}</span>
    </button>
  )
}
