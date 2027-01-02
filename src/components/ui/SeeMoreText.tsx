import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** A long text cut to two lines, with a button that opens and closes the rest. */
// ponytail: decided by length, not by measured height; measure if a very wide or narrow place needs it
export function SeeMoreText({ text }: { text: string }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (text.length <= 60) return <>{text}</>
  return (
    <>
      <span className={open ? 'block' : 'line-clamp-2'}>{text}</span>
      <button
        type="button"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation()
          setOpen(!open)
        }}
        className="mt-0.5 text-[12px] font-semibold text-primary underline-offset-4 hover:underline"
      >
        {open ? t('common.seeLess') : t('common.seeMore')}
      </button>
    </>
  )
}
