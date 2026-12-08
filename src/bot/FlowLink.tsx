import type { Flow } from '../../shared/flow'
import { strings } from '../../shared/strings'
import { useNavigation } from '../NavigationContext'
import { Icon } from '../ui/Icon'

/** The flow a task or routine follows, opened in the 流程 tab; nothing once the flow is deleted. */
export function FlowLink({ flow }: { flow: Flow | undefined }) {
  const { openFlow } = useNavigation()
  if (!flow) return null
  return (
    <button
      type="button"
      onClick={() => openFlow(flow.id)}
      className="mt-1 flex max-w-full items-center gap-1 self-start rounded-sm bg-bubble py-0.5 pr-1.5 pl-1 text-xs text-soft"
    >
      <Icon name="flow" size={13} />
      <span className="truncate">{strings().bot.panel.follows(flow.name)}</span>
    </button>
  )
}
