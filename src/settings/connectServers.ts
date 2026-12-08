import type { McpServerView } from '../../shared/bridge'
import { strings } from '../../shared/strings'
import { connectorOf } from './connectorEntries'
import type { Connectors } from './useConnectors'

/**
 * Adds the servers `names` of `config` and logs in to those that ask for it; when one still does not work, every one
 * of them is taken out again, so nothing broken is left behind, and the first that failed is what it throws.
 */
export async function connectServers(
  connectors: Connectors,
  config: string,
  names: string[],
  onLogin: (name: string) => void,
): Promise<McpServerView[]> {
  let view = await connectors.addServers(config)
  try {
    for (const name of names) {
      if (view.servers.find((server) => server.name === name)?.kind !== 'needsLogin') continue
      onLogin(connectorOf(name)?.name ?? name)
      view = await connectors.logInToServer(name)
    }
    const added = view.servers.filter((server) => names.includes(server.name))
    const broken = added.find((server) => server.kind !== 'ready')
    if (broken)
      throw new Error(
        strings().connectors.detail.failed(
          connectorOf(broken.name)?.name ?? broken.name,
          broken.kind === 'failed' ? broken.message : strings().connectors.page.needsLogin,
        ),
      )
    return added
  } catch (error) {
    for (const name of names) await connectors.removeServer(name)
    throw error
  }
}
