import { Icon } from '../ui/Icon'

/** What a connector lets bots do, one line each. */
export function Abilities({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {lines.map((line) => (
        <li key={line} className="flex items-start gap-2 text-sm">
          <span className="mt-0.5 text-online">
            <Icon name="check" size={14} />
          </span>
          {line}
        </li>
      ))}
    </ul>
  )
}
