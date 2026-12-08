import fs from 'node:fs'
import path from 'node:path'
import { safeStorage } from 'electron'
import { McpLogins, type McpLoginStore } from '../harness/mcpAuth'
import { strings } from '../shared/strings'

const FILE_NAME = 'mcp-logins.bin'

/** The logins to remote MCP servers, sealed with the system keychain in the home; read once, then kept in memory. */
export function createMcpLoginStore(home: string): McpLoginStore {
  const file = path.join(home, FILE_NAME)
  let logins = readLogins(file)
  return {
    read: () => logins,
    write: (next) => {
      if (!safeStorage.isEncryptionAvailable()) throw new Error(strings().harness.mcp.noKeychain)
      fs.writeFileSync(file, safeStorage.encryptString(JSON.stringify(next)), { mode: 0o600 })
      logins = next
    },
  }
}

function readLogins(file: string): McpLogins {
  if (!fs.existsSync(file) || !safeStorage.isEncryptionAvailable()) return {}
  try {
    return McpLogins.parse(JSON.parse(safeStorage.decryptString(fs.readFileSync(file))))
  } catch {
    // sealed by another keychain: each server asks for a login again
    return {}
  }
}
