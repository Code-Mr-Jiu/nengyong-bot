import type { ReactNode } from 'react'
import { strings } from '../../shared/strings'
import { dateLabel } from '../timeLabel'
import { Button, PrimaryButton } from '../ui/Button'
import { RELEASES } from './releases'
import type { UpdateState } from './updateState'
import { WhatsNewLink } from './WhatsNewLink'

export interface UpdateProps {
  update: UpdateState
  busyBots: string[] // names of the bots at work, which the restart stops
  onCheckUpdate: () => void
  onInstallUpdate: () => void
}

/** At the right of 更新记录's title: where updating stands, and the one button that moves it on. */
export function UpdateCheck({ update, onCheckUpdate, onInstallUpdate }: Omit<UpdateProps, 'busyBots'>) {
  const words = strings().settings.update
  const isWorking = update.kind === 'checking' || update.kind === 'downloading' || update.kind === 'restarting'
  return (
    <>
      <Status update={update} />
      {update.kind === 'available' && <PrimaryButton onClick={onInstallUpdate}>{words.install}</PrimaryButton>}
      {update.kind === 'installFailed' && <PrimaryButton onClick={onInstallUpdate}>{words.retry}</PrimaryButton>}
      {update.kind !== 'available' && update.kind !== 'installFailed' && (
        <Button disabled={isWorking} onClick={onCheckUpdate}>
          {words.check}
        </Button>
      )}
    </>
  )
}

function Status({ update }: { update: UpdateState }) {
  const words = strings().settings.update
  switch (update.kind) {
    case 'idle':
    case 'updated':
      return <Line>{words.current(RELEASES[0].version)}</Line>
    case 'checking':
      return <Line>{words.checking}</Line>
    case 'latest':
      return <Line>{words.latest}</Line>
    case 'checkFailed':
      return <Line isFailure>{words.checkFailed(update.message)}</Line>
    case 'available':
      return (
        <Line>
          {words.foundOn(update.check.version, dateLabel(Date.parse(update.check.date)))}{' '}
          <WhatsNewLink version={update.check.version} />
        </Line>
      )
    case 'downloading':
      return <Line>{words.downloading(update.check.version, Math.floor(update.percent))}</Line>
    case 'restarting':
      return <Line>{words.restarting}</Line>
    case 'installFailed':
      return <Line isFailure>{words.installFailedBecause(update.message)}</Line>
    default:
      return update satisfies never
  }
}

function Line({ isFailure = false, children }: { isFailure?: boolean; children: ReactNode }) {
  return (
    <p
      role="status"
      data-failure={isFailure || undefined}
      className="max-w-96 text-right text-sm text-muted data-failure:text-danger"
    >
      {children}
    </p>
  )
}
