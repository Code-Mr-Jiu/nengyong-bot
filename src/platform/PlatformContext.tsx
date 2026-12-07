import { createContext, useContext } from 'react'
import type { NengyongBotBridge } from '../../shared/bridge'
import type { Delegation } from '../../shared/platform/delegation'

/** 聊天里的路由卡要平台委派的现状（任务板缓存）；App 在最外层放进来。 */

interface PlatformContextValue {
  bridge: NengyongBotBridge
  statusOf: (delegationId: string) => Delegation | undefined
  onReject: (delegationId: string, reason: string) => void
  autoStart: boolean // off: a waiting delegation says it waits for the user to click 开工
}

export const PlatformContext = createContext<PlatformContextValue | null>(null)

export const usePlatformContext = (): PlatformContextValue => {
  const value = useContext(PlatformContext)
  if (!value) throw new Error('PlatformContext missing')
  return value
}
