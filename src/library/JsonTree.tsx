import { type ReactNode, useState } from 'react'

const OPEN_DEPTH = 2 // deeper branches start folded, so a big file opens on its outline

/** A parsed JSON value as a tree whose objects and arrays fold. */
export function JsonTree({ value }: { value: unknown }) {
  return <JsonNode name={null} value={value} depth={0} />
}

function JsonNode({ name, value, depth }: { name: string | null; value: unknown; depth: number }) {
  const label = name === null ? null : <span className="text-soft">{name}: </span>
  if (value === null || typeof value !== 'object')
    return (
      <div>
        {label}
        <span data-kind={typeof value} className="text-ink data-[kind=number]:text-accent data-[kind=string]:text-soft">
          {JSON.stringify(value)}
        </span>
      </div>
    )
  return <JsonBranch label={label} value={value} depth={depth} />
}

/** An object or an array; folded, it lays out none of what is inside, so a big file opens at once. */
function JsonBranch({ label, value, depth }: { label: ReactNode; value: object; depth: number }) {
  const [isOpen, setOpen] = useState(depth < OPEN_DEPTH)
  const children = Array.isArray(value)
    ? value.map((child, index) => [String(index), child] as const)
    : Object.entries(value)
  return (
    <details open={isOpen} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {label}
        <span className="text-muted">{Array.isArray(value) ? `[${children.length}]` : `{${children.length}}`}</span>
      </summary>
      {isOpen && (
        <div className="ml-1 border-l border-line pl-4">
          {children.map(([key, child]) => (
            <JsonNode key={key} name={key} value={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </details>
  )
}
