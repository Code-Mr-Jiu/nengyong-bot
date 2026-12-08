import type { TaskPhase } from '../taskPhase'

/** Where a task stands, as a dot: green and breathing while it works, amber while it says nothing, red once it failed. */
export function PhaseDot({ phase }: { phase: TaskPhase }) {
  return (
    <i
      data-phase={phase}
      className="size-1.5 shrink-0 rounded-full bg-muted data-[phase=done]:bg-working data-[phase=failed]:bg-danger data-[phase=running]:animate-pulse data-[phase=running]:bg-working data-[phase=stalled]:bg-warning"
    />
  )
}
