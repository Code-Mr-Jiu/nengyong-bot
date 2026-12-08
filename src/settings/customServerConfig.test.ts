import { expect, it } from 'vitest'
import { type CustomFields, customServerConfig } from './customServerConfig'

const EMPTY: CustomFields = { name: '', url: '', header: '', command: '', env: '', config: '' }

it('makes a remote server of a name, a URL and a header', () => {
  const result = customServerConfig('remote', {
    ...EMPTY,
    name: 'crm',
    url: ' https://crm.example.com/mcp ',
    header: 'Authorization: Bearer abc',
  })
  expect(result).toEqual({
    kind: 'config',
    config: JSON.stringify({
      mcpServers: { crm: { url: 'https://crm.example.com/mcp', headers: { Authorization: 'Bearer abc' } } },
    }),
    names: ['crm'],
  })
})

it('refuses a header without a name before its colon', () => {
  expect(
    customServerConfig('remote', { ...EMPTY, name: 'crm', url: 'https://a.example', header: 'Bearer abc' }),
  ).toEqual({ kind: 'invalid', message: expect.stringContaining('Authorization') })
})

it('makes a local server of a command line and its environment', () => {
  const result = customServerConfig('local', {
    ...EMPTY,
    name: 'notes',
    command: 'npx -y  notes-mcp ~/Notes',
    env: 'API_KEY=a=b\n\n',
  })
  expect(result.kind === 'config' && JSON.parse(result.config)).toEqual({
    mcpServers: { notes: { command: 'npx', args: ['-y', 'notes-mcp', '~/Notes'], env: { API_KEY: 'a=b' } } },
  })
})

it('refuses an environment line that is not NAME=value', () => {
  expect(customServerConfig('local', { ...EMPTY, name: 'notes', command: 'notes', env: 'oops' })).toMatchObject({
    kind: 'invalid',
  })
})

it('asks for a name and a command', () => {
  expect(customServerConfig('local', { ...EMPTY, command: 'notes' })).toMatchObject({ kind: 'invalid' })
})

it('passes a pasted config on as is, naming the servers in it', () => {
  const config = '{"mcpServers":{"a":{"command":"x"},"b":{"url":"https://b.example"}}}'
  expect(customServerConfig('json', { ...EMPTY, config })).toEqual({ kind: 'config', config, names: ['a', 'b'] })
  expect(customServerConfig('json', { ...EMPTY, config: '{oops' })).toEqual({
    kind: 'config',
    config: '{oops',
    names: [],
  })
})
