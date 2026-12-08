import { AnimatePresence } from 'motion/react'
import { useRef, useState } from 'react'
import { strings } from '../../shared/strings'
import { ipcErrorMessage } from '../ipcErrorMessage'
import { Button, PrimaryButton } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Dialog } from '../ui/Dialog'
import { Abilities } from './Abilities'
import { ConnectorBlock } from './ConnectorBlock'
import { ConnectorLogo } from './ConnectorLogo'
import { type ConnectorEntry, connectorOf, statusOf } from './connectorEntries'
import { Facts } from './Facts'
import { McpTools } from './McpTools'
import { SheetHeader } from './SheetHeader'
import type { Connectors } from './useConnectors'

interface Props {
  connectors: Connectors
  entry: ConnectorEntry
  onClose: () => void
}

/** An added connector: what it does, who can use it, how it is connected; logging in again, reconnecting, removing. */
export function ManageConnectorDialog({ connectors, entry, onClose }: Props) {
  const words = strings().connectors.manage
  const status = statusOf(entry)
  const [busy, setBusy] = useState<'fixing' | 'removing' | null>(null)
  const [error, setError] = useState('')
  const [isConfirming, setIsConfirming] = useState(false)
  const isCancelled = useRef(false)

  const run = async (kind: 'fixing' | 'removing', action: () => Promise<unknown>) => {
    isCancelled.current = false
    setBusy(kind)
    setError('')
    try {
      await action()
    } catch (failure) {
      if (!isCancelled.current) setError(ipcErrorMessage(failure))
    }
    setBusy(null)
  }
  const remove = () =>
    run('removing', () =>
      entry.kind === 'mcp'
        ? connectors.removeServer(entry.id)
        : connectors.setProgramAdded(entry.kind, entry.id, false),
    )
  const fix = () =>
    run('fixing', () =>
      status === 'needsLogin' ? connectors.logInToServer(entry.id) : connectors.reconnectServer(entry.id),
    )
  const close = () => {
    void connectors.cancelLogin()
    onClose()
  }

  return (
    <Dialog labelledBy="connector-manage-title" onClose={close} className="w-[560px] rounded-2xl bg-canvas">
      <SheetHeader
        titleId="connector-manage-title"
        title={entry.name}
        logo={<ConnectorLogo id={entry.id} name={entry.name} size={32} status={status} />}
        onClose={close}
      />
      <p
        data-problem={status !== 'ready' || undefined}
        className="px-5 pt-1 pl-[62px] text-sm text-muted data-problem:text-danger"
      >
        {statusLine(entry)}
      </p>
      <div className="max-h-[min(460px,60vh)] overflow-y-auto px-5 pb-5">
        {entry.kind !== 'mcp' ? (
          <>
            <ConnectorBlock title={words.can}>
              <Abilities lines={canOf(entry.id)} />
            </ConnectorBlock>
            <ConnectorBlock title={words.who}>
              <p className="text-sm">{words.allBots}</p>
            </ConnectorBlock>
            <ConnectorBlock title={words.how}>
              <Facts
                facts={[
                  [strings().connectors.detail.path, entry.program.path],
                  [strings().connectors.detail.version, entry.program.version],
                ]}
              />
            </ConnectorBlock>
          </>
        ) : (
          <>
            {entry.server.kind === 'ready' && (
              <ConnectorBlock title={words.tools(entry.server.tools.length)}>
                <McpTools tools={entry.server.tools} />
              </ConnectorBlock>
            )}
            <ConnectorBlock title={words.who}>
              <p className="text-sm">
                {entry.server.bots.length > 0
                  ? strings().connectors.page.names(entry.server.bots)
                  : strings().connectors.page.noBot}
              </p>
              <p className="mt-1 text-xs text-muted">{words.whoHint}</p>
            </ConnectorBlock>
            <ConnectorBlock title={words.how}>
              <pre className="overflow-x-auto rounded-md bg-bubble px-3 py-2.5 font-mono text-xs leading-5">
                {entry.server.config}
              </pre>
            </ConnectorBlock>
          </>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
        <p role="alert" className="basis-full text-sm text-danger empty:hidden">
          {error}
        </p>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => setIsConfirming(true)}
          className="mr-auto -ml-2.5 h-8 rounded-md px-2.5 text-sm text-danger disabled:opacity-40"
        >
          {words.remove}
        </button>
        {entry.kind === 'mcp' &&
          (busy === 'fixing' && status === 'needsLogin' ? (
            <Button
              onClick={() => {
                isCancelled.current = true
                void connectors.cancelLogin()
              }}
            >
              {strings().connectors.detail.cancel}
            </Button>
          ) : status === 'ready' ? (
            <Button disabled={busy !== null} onClick={fix}>
              {busy === 'fixing' ? strings().connectors.detail.connecting : words.reconnect}
            </Button>
          ) : (
            <PrimaryButton disabled={busy !== null} onClick={fix}>
              {busy === 'fixing'
                ? strings().connectors.detail.connecting
                : status === 'needsLogin'
                  ? words.login
                  : words.reconnect}
            </PrimaryButton>
          ))}
      </footer>
      <AnimatePresence>
        {isConfirming && (
          <ConfirmDialog
            title={words.removeTitle(entry.name)}
            body={words.removeConfirm(entry.name)}
            confirmLabel={words.remove}
            onConfirm={() => void remove()}
            onClose={() => setIsConfirming(false)}
          />
        )}
      </AnimatePresence>
    </Dialog>
  )
}

function statusLine(entry: ConnectorEntry): string {
  const words = strings().connectors
  if (entry.kind !== 'mcp') return entry.program.version || entry.program.path
  switch (entry.server.kind) {
    case 'ready':
      return words.manage.ready
    case 'needsLogin':
      return words.page.needsLogin
    case 'failed':
      return entry.server.message
    default:
      return entry.server satisfies never
  }
}

/** What a program of the directory lets bots do: its own lines, or what every coding agent does. */
function canOf(id: string): string[] {
  const known = connectorOf(id)
  return (known && strings().connectors.items[known.id].can) ?? strings().connectors.cliCan
}
