import { AnimatePresence } from 'motion/react'
import { type ReactNode, useState } from 'react'
import { ImagePreview, type PreviewImage } from './ImagePreview'
import { strings } from '../../shared/strings'

/**
 * The images a user sent: one as itself, several stacked into a single card that says how many,
 * so a message takes the room of one image however many it carries. A click opens them large.
 */
export function SentImages({ images }: { images: PreviewImage[] }) {
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [first] = images
  const second: PreviewImage | undefined = images[1]
  const third: PreviewImage | undefined = images[2]
  const words = strings().chat.messages
  const open = () => setIsPreviewing(true)
  return (
    <>
      <AnimatePresence>
        {isPreviewing && <ImagePreview images={images} onClose={() => setIsPreviewing(false)} />}
      </AnimatePresence>
      {second ? (
        <button
          type="button"
          aria-label={words.viewImages(images.length)}
          onClick={open}
          className="group/stack relative mx-3.5 mt-2.5 mb-3.5 block h-[159px] w-[212px] rounded-xl bg-none"
        >
          {third && (
            <StackCard
              image={third}
              className="-translate-x-2 translate-y-1 -rotate-5 group-hover/stack:-translate-x-5 group-hover/stack:translate-y-0.5 group-hover/stack:-rotate-8 group-focus-visible/stack:-translate-x-5 group-focus-visible/stack:translate-y-0.5 group-focus-visible/stack:-rotate-8"
            />
          )}
          <StackCard
            image={second}
            className="translate-x-2 translate-y-0.5 rotate-4 group-hover/stack:translate-x-5 group-hover/stack:translate-y-0 group-hover/stack:rotate-8 group-focus-visible/stack:translate-x-5 group-focus-visible/stack:translate-y-0 group-focus-visible/stack:rotate-8"
          />
          <StackCard
            image={first}
            className="group-hover/stack:-translate-y-0.5 group-focus-visible/stack:-translate-y-0.5"
          >
            <span className="absolute right-2 bottom-2 flex h-[22px] items-center rounded-full bg-black/55 px-2 text-xs font-medium text-white backdrop-blur-md">
              {words.imageCount(images.length)}
            </span>
          </StackCard>
        </button>
      ) : (
        <button type="button" aria-label={words.viewImage(first.name)} onClick={open} className="block rounded-2xl">
          <img src={first.src} alt={first.name} className="max-h-60 max-w-[280px] rounded-2xl shadow-ring" />
        </button>
      )}
    </>
  )
}

/** One card of the stack: cropped from the top, where a screenshot keeps its title; the ring parts it from the card under it. */
function StackCard({ image, className, children }: { image: PreviewImage; className: string; children?: ReactNode }) {
  return (
    <span
      className={`absolute inset-0 overflow-hidden rounded-xl bg-bubble shadow-card ring-2 ring-canvas transition-transform duration-300 ease-sharp ${className}`}
    >
      <img src={image.src} alt="" className="size-full object-cover object-top" />
      {children}
    </span>
  )
}
