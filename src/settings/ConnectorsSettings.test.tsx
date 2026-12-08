import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type { CliToolView, CodingAgentView, McpConfigView, McpServerView } from '../../shared/bridge'
import { ConnectorsSettings } from './ConnectorsSettings'

afterEach(cleanup)

const CLAUDE: CodingAgentView = {
  kind: 'installed',
  id: 'claude',
  name: 'Claude Code',
  version: '2.1.336',
  path: '/usr/local/bin/claude',
  isAdded: false,
}
const EGO: CliToolView = {
  kind: 'installed',
  id: 'ego-lite',
  name: 'ego lite',
  version: '0.6.4.28',
  path: '/Users/me/.local/bin/ego-browser',
  isAdded: false,
}
const PLAYWRIGHT: McpServerView = {
  kind: 'ready',
  name: 'playwright',
  tools: [{ name: 'browser_click', description: '点击页面上的元素' }, { name: 'browser_close' }],
  config: '{"command":"npx"}',
  bots: ['小助手'],
}

/** A main process kept in memory: `connect` decides how each added server turns out. */
function fakeBridge(
  start: { agents?: CodingAgentView[]; tools?: CliToolView[]; servers?: McpServerView[] },
  connect: (name: string) => McpServerView = (name) => ({ ...PLAYWRIGHT, name }),
) {
  let agents = start.agents ?? []
  let tools = start.tools ?? []
  let servers = start.servers ?? []
  const view = async (): Promise<McpConfigView> => ({ problem: null, servers })
  const replace = (server: McpServerView) => {
    servers = [...servers.filter((other) => other.name !== server.name), server]
  }
  return {
    getCodingAgents: vi.fn(async () => agents),
    setCodingAgentAdded: vi.fn(async (id: string, isAdded: boolean) => {
      agents = agents.map((agent) => (agent.id === id && agent.kind === 'installed' ? { ...agent, isAdded } : agent))
      return agents
    }),
    getCliTools: vi.fn(async () => tools),
    setCliToolAdded: vi.fn(async (id: string, isAdded: boolean) => {
      tools = tools.map((tool) => (tool.id === id && tool.kind === 'installed' ? { ...tool, isAdded } : tool))
      return tools
    }),
    getMcpConfig: vi.fn(view),
    addMcpServers: vi.fn(async (config: string) => {
      for (const name of Object.keys(JSON.parse(config).mcpServers)) replace(connect(name))
      return view()
    }),
    removeMcpServer: vi.fn(async (name: string) => {
      servers = servers.filter((server) => server.name !== name)
      return view()
    }),
    reconnectMcpServer: vi.fn(view),
    loginMcpServer: vi.fn(async (name: string) => {
      replace({ ...PLAYWRIGHT, name })
      return view()
    }),
    cancelMcpLogin: vi.fn(async () => {}),
  }
}

const renderPage = async (bridge: ReturnType<typeof fakeBridge>) => {
  await act(async () => {
    render(<ConnectorsSettings bridge={bridge} />)
  })
}

const openDirectory = async () => {
  await userEvent.click(screen.getAllByRole('button', { name: '添加连接器' })[0] ?? document.body)
  return screen.findByRole('dialog', { name: '添加连接器' })
}

it('starts empty for a new user, and points at the coding agents already on this computer', async () => {
  await renderPage(fakeBridge({ agents: [CLAUDE] }))
  expect(screen.getByText('还没有连接器')).toBeInTheDocument()
  expect(screen.getByText(/这台电脑上还装了 Claude Code。/)).toBeInTheDocument()
})

it('adds a coding agent found on this computer from the directory', async () => {
  const bridge = fakeBridge({ agents: [CLAUDE] })
  await renderPage(bridge)
  const dialog = await openDirectory()
  await userEvent.click(within(dialog).getByRole('button', { name: /Claude Code/ }))
  expect(await within(dialog).findByText('/usr/local/bin/claude')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: '添加' }))
  expect(bridge.setCodingAgentAdded).toHaveBeenCalledWith('claude', true)
  expect(await within(dialog).findByText('Claude Code 连上了')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: '完成' }))
  expect(await screen.findByRole('button', { name: '管理 Claude Code' })).toBeInTheDocument()
})

it('adds ego lite found on this computer from the browser connectors, and takes it out again', async () => {
  const bridge = fakeBridge({ tools: [EGO] })
  await renderPage(bridge)
  await userEvent.click(screen.getByRole('button', { name: '看看' }))
  const dialog = await screen.findByRole('dialog', { name: '添加连接器' })
  expect(within(dialog).getByRole('button', { name: '浏览器' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(within(dialog).getByRole('button', { name: /ego lite/ }))
  expect(await within(dialog).findByText('/Users/me/.local/bin/ego-browser')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: '添加' }))
  expect(bridge.setCliToolAdded).toHaveBeenCalledWith('ego-lite', true)
  expect(await within(dialog).findByText('所有 Bot 的后台任务都能用它了。')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: '完成' }))
  await userEvent.click(await screen.findByRole('button', { name: '管理 ego lite' }))
  const manage = await screen.findByRole('dialog', { name: 'ego lite' })
  await userEvent.click(within(manage).getByRole('button', { name: '移除' }))
  await userEvent.click(
    within(await screen.findByRole('dialog', { name: '移除「ego lite」？' })).getByRole('button', { name: '移除' }),
  )
  expect(bridge.setCliToolAdded).toHaveBeenCalledWith('ego-lite', false)
})

it('points at the download of ego lite while this computer does not have it', async () => {
  await renderPage(fakeBridge({ tools: [{ kind: 'missing', id: 'ego-lite', name: 'ego lite' }] }))
  const dialog = await openDirectory()
  await userEvent.click(within(dialog).getByRole('button', { name: /ego lite/ }))
  expect(await within(dialog).findByRole('link', { name: '下载 ego lite' })).toHaveAttribute(
    'href',
    'https://lite.ego.app',
  )
  expect(within(dialog).getByRole('button', { name: '重新检测' })).toBeInTheDocument()
})

it('logs in to a connector that asks for it right after adding it', async () => {
  const bridge = fakeBridge({}, (name) => ({ kind: 'needsLogin', name, config: '{}', bots: [] }))
  const logIn = bridge.loginMcpServer.getMockImplementation()
  const browser = Promise.withResolvers<void>()
  bridge.loginMcpServer.mockImplementation(async (name) => {
    await browser.promise
    return (await logIn?.(name)) ?? { problem: null, servers: [] }
  })
  await renderPage(bridge)
  const dialog = await openDirectory()
  await userEvent.click(within(dialog).getByRole('button', { name: /Notion/ }))
  await userEvent.click(await within(dialog).findByRole('button', { name: '去浏览器登录' }))
  expect(bridge.addMcpServers).toHaveBeenCalledWith('{"mcpServers":{"notion":{"url":"https://mcp.notion.com/mcp"}}}')
  expect(await within(dialog).findByText(/在浏览器里登录 Notion/)).toBeInTheDocument()
  expect(within(dialog).queryByText('已经加上了')).not.toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: '取消' })).toBeInTheDocument()
  await act(async () => browser.resolve())
  expect(bridge.loginMcpServer).toHaveBeenCalledWith('notion')
  expect(await within(dialog).findByText(/找到 2 个工具。小助手现在就能用/)).toBeInTheDocument()
})

it('takes out a connector that does not connect, and says why', async () => {
  const bridge = fakeBridge({}, (name) => ({ kind: 'failed', name, message: '找不到 npx', config: '{}', bots: [] }))
  await renderPage(bridge)
  const dialog = await openDirectory()
  await userEvent.click(within(dialog).getByRole('button', { name: /Playwright/ }))
  await userEvent.click(await within(dialog).findByRole('button', { name: '添加' }))
  expect(await within(dialog).findByText('Playwright 连不上：找不到 npx')).toBeInTheDocument()
  expect(bridge.removeMcpServer).toHaveBeenCalledWith('playwright')
})

it('adds an MCP server from its JSON straight from the page, with no directory behind it', async () => {
  const bridge = fakeBridge({ servers: [PLAYWRIGHT] })
  await renderPage(bridge)
  await userEvent.click(screen.getByRole('button', { name: '添加 MCP' }))
  const dialog = await screen.findByRole('dialog', { name: '添加 MCP' })
  expect(within(dialog).queryByRole('button', { name: '返回' })).not.toBeInTheDocument()
  const config = '{"mcpServers":{"lovart":{"url":"https://lgw.lovart.ai/v1/openapi/mcp/widgets"}}}'
  await userEvent.click(within(dialog).getByLabelText('MCP 服务给的 JSON'))
  await userEvent.paste(config)
  await userEvent.click(within(dialog).getByRole('button', { name: '连接' }))
  expect(bridge.addMcpServers).toHaveBeenCalledWith(config)
  expect(await within(dialog).findByText('lovart 连上了')).toBeInTheDocument()
})

it('takes out every server of a pasted JSON when one of them does not connect', async () => {
  const bridge = fakeBridge({ servers: [PLAYWRIGHT] }, (name) =>
    name === 'broken'
      ? { kind: 'failed', name, message: '找不到 npx', config: '{}', bots: [] }
      : { ...PLAYWRIGHT, name },
  )
  await renderPage(bridge)
  await userEvent.click(screen.getByRole('button', { name: '添加 MCP' }))
  const dialog = await screen.findByRole('dialog', { name: '添加 MCP' })
  await userEvent.click(within(dialog).getByLabelText('MCP 服务给的 JSON'))
  await userEvent.paste('{"mcpServers":{"lovart":{"url":"https://lgw.lovart.ai/mcp"},"broken":{"command":"npx"}}}')
  await userEvent.click(within(dialog).getByRole('button', { name: '连接' }))
  expect(await within(dialog).findByText('broken 连不上：找不到 npx')).toBeInTheDocument()
  expect(bridge.removeMcpServer.mock.calls).toEqual([['lovart'], ['broken']])
})

it('narrows the directory to what the search finds', async () => {
  await renderPage(fakeBridge({}))
  const dialog = await openDirectory()
  await userEvent.type(within(dialog).getByRole('searchbox'), 'figma')
  expect(within(dialog).getByRole('button', { name: /Figma/ })).toBeInTheDocument()
  expect(within(dialog).queryByRole('button', { name: /Notion/ })).not.toBeInTheDocument()
})

it('filters the added connectors by type once there are both', async () => {
  await renderPage(fakeBridge({ agents: [{ ...CLAUDE, isAdded: true }], servers: [PLAYWRIGHT] }))
  await userEvent.click(screen.getByRole('button', { name: 'MCP 1' }))
  expect(screen.getByRole('button', { name: '管理 Playwright' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '管理 Claude Code' })).not.toBeInTheDocument()
})

it('removes a connector after asking', async () => {
  const bridge = fakeBridge({ servers: [PLAYWRIGHT] })
  await renderPage(bridge)
  await userEvent.click(screen.getByRole('button', { name: '管理 Playwright' }))
  const dialog = await screen.findByRole('dialog', { name: 'Playwright' })
  expect(within(dialog).getByText('小助手')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: '移除' }))
  await userEvent.click(
    within(await screen.findByRole('dialog', { name: '移除「Playwright」？' })).getByRole('button', { name: '移除' }),
  )
  expect(bridge.removeMcpServer).toHaveBeenCalledWith('playwright')
  expect(await screen.findByText('还没有连接器')).toBeInTheDocument()
})
