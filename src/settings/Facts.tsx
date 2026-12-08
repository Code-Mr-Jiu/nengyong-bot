/** A few labelled values of a connector, like where its program is and which version. */
export function Facts({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-md bg-bubble px-3 py-2.5 text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 font-mono text-xs leading-5 break-all">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
