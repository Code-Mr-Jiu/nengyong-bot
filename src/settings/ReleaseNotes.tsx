import { useState } from 'react'
import { strings } from '../../shared/strings'
import { Collapsible } from '../ui/Collapsible'
import { Icon } from '../ui/Icon'
import { BusyWarning } from './BusyWarning'
import { ReleaseFigure } from './ReleaseFigure'
import { type Release, RELEASES } from './releases'
import { SettingsPage } from './SettingsSection'
import { UpdateCheck, type UpdateProps } from './UpdateCheck'

/** Updates: checking for a newer version, and what each version changed, newest first. Opened from the version at the bottom of the settings pages. */
export function ReleaseNotes({ busyBots, ...updateProps }: UpdateProps) {
  const words = strings().settings.releaseNotes
  const [current, ...earlier] = RELEASES
  const [openVersions, setOpenVersions] = useState<ReadonlySet<string>>(() => new Set([current.version]))
  const isAllEarlierOpen = earlier.every((release) => openVersions.has(release.version))
  const toggle = (version: string) =>
    setOpenVersions((open) => {
      const next = new Set(open)
      if (!next.delete(version)) next.add(version)
      return next
    })
  const toggleAllEarlier = () =>
    setOpenVersions((open) => {
      const next = new Set(open)
      for (const release of earlier) {
        if (isAllEarlierOpen) next.delete(release.version)
        else next.add(release.version)
      }
      return next
    })
  const showsBusyWarning = updateProps.update.kind === 'available' || updateProps.update.kind === 'installFailed'
  return (
    <SettingsPage title={words.title} actions={<UpdateCheck {...updateProps} />}>
      {showsBusyWarning && <BusyWarning names={busyBots} />}
      <div className="mt-8">
        <ReleaseArticle
          release={current}
          isCurrent
          isOpen={openVersions.has(current.version)}
          onToggle={() => toggle(current.version)}
        />
      </div>
      {earlier.length > 0 && (
        <>
          <div className="mt-10 mb-1 flex items-center gap-3 text-xs text-muted">
            <span>{words.earlier(earlier.length)}</span>
            <span className="h-px flex-1 bg-line" />
            <button
              type="button"
              onClick={toggleAllEarlier}
              className="-mr-1.5 rounded-md px-1.5 py-0.5 text-soft hover:text-ink"
            >
              {isAllEarlierOpen ? words.collapseAll : words.expandAll}
            </button>
          </div>
          <div className="divide-y divide-line">
            {earlier.map((release) => (
              <ReleaseArticle
                key={release.version}
                release={release}
                isCurrent={false}
                isOpen={openVersions.has(release.version)}
                onToggle={() => toggle(release.version)}
              />
            ))}
          </div>
        </>
      )}
    </SettingsPage>
  )
}

interface ArticleProps {
  release: Release
  isCurrent: boolean
  isOpen: boolean
  onToggle: () => void
}

/** One version: its number, title and date on one line; what it changed folds open below. */
function ReleaseArticle({ release, isCurrent, isOpen, onToggle }: ArticleProps) {
  const words = strings().settings.releaseNotes
  return (
    <article aria-label={release.version}>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3 rounded-lg px-3 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2.5 text-md font-semibold text-soft">
            <span className="shrink-0 font-mono text-sm">{release.version}</span>
            <span className="truncate">{release.title}</span>
            {isCurrent && (
              <span className="shrink-0 self-center rounded-sm bg-accent/10 px-1.5 text-xs font-medium text-accent">
                {words.current}
              </span>
            )}
          </span>
        </span>
        <time dateTime={release.date} className="shrink-0 text-xs text-muted">
          {release.date}
        </time>
        <span data-open={isOpen || undefined} className="text-muted transition-transform data-open:rotate-90">
          <Icon name="chevron" size={16} />
        </span>
      </button>
      <Collapsible isOpen={isOpen}>
        <div className="pb-8">
          {release.highlights.map((highlight) => (
            <section key={highlight.title} className="mt-6">
              <h4 className="text-base font-semibold">{highlight.title}</h4>
              <p className="mt-1.5 mb-4 text-md leading-relaxed text-soft">{highlight.text}</p>
              <ReleaseFigure media={highlight.media} />
            </section>
          ))}
          {release.highlights.length > 0 && (
            <h4 className="mt-8 text-sm font-semibold text-muted">{words.otherImprovements}</h4>
          )}
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-md leading-relaxed text-soft marker:text-muted">
            {release.others.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </Collapsible>
    </article>
  )
}
