import type { ReactNode } from 'react'

/** The bottom of a page of a connector dialog: what is going on or what went wrong on the left, its buttons on the right. */
export function SheetFooter({ busy, error, children }: { busy: string | null; error: string; children: ReactNode }) {
  return (
    <footer className="flex items-center gap-2 border-t border-line px-5 py-3">
      <p role="status" className="mr-auto flex min-w-0 items-center gap-2 text-sm text-muted">
        {busy && <span className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-line border-t-ink" />}
        {busy ?? <span className="text-danger">{error}</span>}
      </p>
      {children}
    </footer>
  )
}
