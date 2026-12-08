import { useState } from 'react'
import type { McpToolView } from '../../shared/bridge'
import { strings } from '../../shared/strings'
import { Collapsible } from '../ui/Collapsible'

/** The tools an MCP server offers, by name; clicking one says what it does. */
export function McpTools({ tools }: { tools: McpToolView[] }) {
  const [openName, setOpenName] = useState<string>()
  const open = tools.find((tool) => tool.name === openName)
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 font-mono">
        {tools.map((tool) => (
          <button
            key={tool.name}
            type="button"
            aria-expanded={tool.name === openName}
            onClick={() => setOpenName(tool.name === openName ? undefined : tool.name)}
            className="rounded-sm bg-bubble px-2 text-xs leading-[22px] text-soft aria-expanded:bg-ink aria-expanded:text-canvas"
          >
            {tool.name}
          </button>
        ))}
      </div>
      <Collapsible isOpen={open !== undefined}>
        <p className="pt-2.5 text-xs leading-relaxed text-muted">
          {open?.description || strings().connectors.manage.noDescription}
        </p>
      </Collapsible>
    </div>
  )
}
