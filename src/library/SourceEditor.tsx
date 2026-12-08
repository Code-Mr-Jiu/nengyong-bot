import type { KeyboardEvent } from 'react'
import { strings } from '../../shared/strings'

interface Props {
  path: string
  value: string
  onChange: (value: string) => void
  onSave: () => void // ⌘S / Ctrl+S
}

/**
 * The file's text, to edit in place, numbered by line. The numbers sit on a copy of the text laid out exactly like the
 * field, so a wrapped line keeps one number; the field grows with the copy and the whole thing scrolls as one.
 */
export function SourceEditor({ path, value, onChange, onSave }: Props) {
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    if (!event.repeat) onSave()
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="grid min-h-full font-mono text-xs leading-relaxed">
        <div
          aria-hidden
          className="pointer-events-none col-start-1 row-start-1 py-4 pr-6 pl-14 break-words whitespace-pre-wrap text-transparent"
        >
          {value.split('\n').map((line, index) => (
            <div key={index} className="relative">
              <span className="absolute -left-12 w-9 text-right text-muted select-none">{index + 1}</span>
              {line || ' '}
            </div>
          ))}
        </div>
        <textarea
          aria-label={strings().library.source}
          title={path}
          value={value}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          className="col-start-1 row-start-1 resize-none overflow-hidden bg-transparent py-4 pr-6 pl-14 break-words whitespace-pre-wrap text-ink outline-none"
        />
      </div>
    </div>
  )
}
