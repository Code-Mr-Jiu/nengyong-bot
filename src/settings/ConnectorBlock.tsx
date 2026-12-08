import type { ReactNode } from 'react'

/** A titled block of a connector dialog's page: what it does, who can use it, how it connects. */
export function ConnectorBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="pt-5 pb-2 text-xs font-medium text-muted">{title}</h3>
      {children}
    </section>
  )
}
