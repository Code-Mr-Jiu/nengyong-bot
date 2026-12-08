import { motion } from 'motion/react'
import { useId, useRef, useState } from 'react'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { EASE_SHARP } from '../ui/motion'
import { strings } from '../../shared/strings'

export interface PreviewImage {
  src: string
  name: string
}

/**
 * Images at full size over the darkened app, zooming in and out with the dialog; Esc, × or a click beside the image closes.
 * Several page with ← →, the arrows at the sides or the thumbnails along the bottom, starting from the first.
 * The dialog fills the window, so a click beside the image lands on it and its own shadow stays off screen.
 */
export function ImagePreview({ images, onClose }: { images: PreviewImage[]; onClose: () => void }) {
  const id = useId()
  const thumbnails = useRef<HTMLUListElement>(null)
  const [shown, setShown] = useState({ index: 0, step: 0 })
  const words = strings().chat.preview
  const image = images[shown.index]
  const isGallery = images.length > 1

  const go = (index: number) => {
    if (index < 0 || index >= images.length || index === shown.index) return
    setShown({ index, step: Math.sign(index - shown.index) })
    thumbnails.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <Dialog
      labelledBy={id}
      onClose={onClose}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
        if (step === 0) return
        event.preventDefault()
        go(shown.index + step)
      }}
      // the chat's top bar drags the window whatever covers it; over the preview a click there should close it
      className="no-drag grid size-full max-h-none max-w-none grid-rows-[60px_minmax(0,1fr)_auto] bg-transparent backdrop:bg-black/85!"
    >
      <header
        aria-live="polite"
        className="pointer-events-none flex min-w-0 items-center justify-center gap-2 px-16 text-sm text-white"
      >
        <span id={id} className="truncate font-medium">
          {image.name}
        </span>
        {isGallery && (
          <span className="shrink-0 text-white/60 tabular-nums">
            {shown.index + 1} / {images.length}
          </span>
        )}
      </header>
      <button
        type="button"
        aria-label={words.close}
        onClick={onClose}
        className="absolute top-3.5 right-4 grid size-8 place-items-center rounded-full bg-white/15 text-white"
      >
        <Icon name="close" size={16} />
      </button>
      <div
        data-gallery={isGallery || undefined}
        className="pointer-events-none grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center px-4 pb-4 sm:data-gallery:px-20"
      >
        <motion.img
          key={shown.index}
          initial={shown.step === 0 ? false : { opacity: 0, x: shown.step * 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.22, ease: EASE_SHARP }}
          src={image.src}
          alt={image.name}
          className="pointer-events-auto max-h-full max-w-full rounded-xl object-contain shadow-modal"
        />
      </div>
      {isGallery && (
        <>
          <PageButton
            label={words.previous}
            isAtEnd={shown.index === 0}
            onClick={() => go(shown.index - 1)}
            className="left-4 [&>svg]:rotate-180"
          />
          <PageButton
            label={words.next}
            isAtEnd={shown.index === images.length - 1}
            onClick={() => go(shown.index + 1)}
            className="right-4"
          />
          <ul
            ref={thumbnails}
            aria-label={words.thumbnails}
            className="flex max-w-full justify-self-center gap-1.5 overflow-x-auto px-4 pt-1 pb-5"
          >
            {images.map((each, index) => (
              <li key={index} className="shrink-0">
                <button
                  type="button"
                  aria-label={words.goTo(index + 1)}
                  aria-current={index === shown.index}
                  onClick={() => go(index)}
                  className="block size-11 overflow-hidden rounded-lg opacity-45 transition-opacity duration-150 hover:opacity-80 focus-visible:opacity-80 focus-visible:ring-2 focus-visible:ring-white/50 aria-current:opacity-100 aria-current:ring-2 aria-current:ring-white"
                >
                  <img src={each.src} alt="" className="size-full object-cover object-top" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  )
}

// aria-disabled, not disabled: a disabled button drops the focus out of the dialog, and the arrow keys with it
function PageButton({
  label,
  isAtEnd,
  onClick,
  className,
}: {
  label: string
  isAtEnd: boolean
  onClick: () => void
  className: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={isAtEnd}
      onClick={onClick}
      className={`absolute top-1/2 -mt-5 grid size-10 place-items-center rounded-full bg-white/15 text-white transition-opacity duration-150 aria-disabled:opacity-30 ${className}`}
    >
      <Icon name="chevron" size={20} />
    </button>
  )
}
