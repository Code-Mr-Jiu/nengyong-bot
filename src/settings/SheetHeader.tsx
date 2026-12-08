import type { ReactNode } from 'react'
import { strings } from '../../shared/strings'
import { IconButton } from '../ui/IconButton'

interface Props {
  titleId: string // the dialog is labelled by it
  title: string
  logo?: ReactNode // before the title
  onBack?: () => void
  onClose: () => void
}

/** The top of a page of a connector dialog: back where there is a page to go back to, the title, close. */
export function SheetHeader({ titleId, title, logo, onBack, onClose }: Props) {
  const words = strings().connectors.directory
  return (
    <header className="flex items-center gap-2.5 pt-4 pr-3 pl-5">
      {onBack && <IconButton icon="arrowLeft" label={words.back} onClick={onBack} className="-ml-2.5" />}
      {logo}
      <h2 id={titleId} className="min-w-0 flex-1 truncate text-lg font-semibold">
        {title}
      </h2>
      <IconButton icon="close" label={words.close} onClick={onClose} />
    </header>
  )
}
