import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useDirection } from '@/context/DirectionContext'
import { findTourAnchor, litArea, placeTourBox, type Box, type TourSide } from '@/lib/tourPlacement'
import { cn } from '@/lib/utils'

/** Room a step's box needs above or below the element it explains. */
const BOX_ROOM = 300

/** Pill-style progress indicator: the current step's dot elongates into a bar. */
function TourProgressDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex items-center gap-1" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 rounded-full transition-all duration-300',
            i + 1 === current ? 'w-5 bg-primary' : i + 1 < current ? 'w-1.5 bg-primary/40' : 'w-1.5 bg-slate-200',
          )}
        />
      ))}
    </div>
  )
}

export interface TourTooltipProps {
  stepId: string
  step: number
  totalSteps: number
  title: string
  description: string
  nextLabel: string
  onSkip: () => void
  onBack?: () => void
  onNext: () => void
  /** Whether this is the step the tour is on. */
  open: boolean
  /** Preferred side; another one is taken when it has no room. */
  side?: TourSide
  align?: 'start' | 'center' | 'end'
  children: ReactNode
  className?: string
}

/** Marks an element as a tour step. While `open`, everything but the element is darkened and the box explains it. */
export function TourTooltip({ stepId, open, side = 'bottom', children, className, ...box }: TourTooltipProps) {
  const anchorRef = useRef<HTMLDivElement>(null)
  // scrolled to the middle together with its box
  const margin = side === 'top' ? 'scrollMarginTop' : 'scrollMarginBottom'

  return (
    <div ref={anchorRef} data-tour-step={stepId} style={open ? { [margin]: BOX_ROOM } : undefined} className={cn('relative', className)}>
      {children}
      {open && createPortal(<TourSpotlight stepId={stepId} anchorRef={anchorRef} side={side} {...box} />, document.body)}
    </div>
  )
}

const same = (a: object | null, b: object | null) => JSON.stringify(a) === JSON.stringify(b)
// The box is drawn outside the page but React still hands its clicks to what the step wraps, e.g. a table row that opens on click.
const keepInside = (event: SyntheticEvent) => event.stopPropagation()

function TourSpotlight({
  stepId, anchorRef, side, align, step, totalSteps, title, description, nextLabel, onSkip, onBack, onNext,
}: Omit<TourTooltipProps, 'open' | 'children' | 'className' | 'side'> & { side: TourSide; anchorRef: React.RefObject<HTMLDivElement | null> }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const boxRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ lit: Box; left: number; top: number } | null>(null)
  const atEnd = (align === 'end') !== (dir === 'rtl')

  // Follows the element: pages keep loading, scrolling and resizing under the tour.
  useEffect(() => {
    let frame = 0
    let scrolledAt = 0
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const anchor = anchorRef.current
      const size = boxRef.current
      if (!anchor || !size || findTourAnchor(stepId) !== anchor) return setPlace(null) // a copy for another screen size
      const view = { width: document.documentElement.clientWidth, height: window.innerHeight }
      const target = anchor.getBoundingClientRect()
      const lit = litArea(target, view)
      if (!scrolledAt || (!lit && performance.now() - scrolledAt > 1200)) {
        scrolledAt = performance.now()
        anchor.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          block: target.height + BOX_ROOM > view.height ? 'start' : 'center',
          inline: 'nearest',
        })
      }
      const next = lit && { lit, ...placeTourBox(lit, { width: size.offsetWidth, height: size.offsetHeight }, view, side, atEnd) }
      setPlace((current) => (same(current, next) ? current : next))
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [anchorRef, stepId, side, atEnd])

  const shown = place !== null
  useEffect(() => {
    if (shown) boxRef.current?.focus({ preventScroll: true })
  }, [shown])

  return (
    <div className="no-print" onClick={keepInside} onPointerDown={keepInside} onMouseDown={keepInside} onKeyDown={(event) => {
      event.stopPropagation()
      if (event.key === 'Escape') onSkip()
    }}>
      {/* the page waits while the tour is open; the shadow around the light is the dark layer, cut off at the window's edge */}
      <div className="fixed inset-0 z-[1001] overflow-hidden" aria-hidden="true">
        <div
          data-tour-light
          className="absolute rounded-[12px] shadow-[0_0_0_100vmax_rgba(15,23,42,0.6)]"
          style={place ? { left: place.lit.left, top: place.lit.top, width: place.lit.right - place.lit.left, height: place.lit.bottom - place.lit.top } : { left: '50%', top: '50%' }}
        />
      </div>
      <div
        ref={boxRef}
        dir={dir}
        role="dialog"
        aria-modal="true"
        data-note
        aria-label={title}
        tabIndex={-1}
        style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }}
        className="fixed z-[9999] w-[360px] max-w-[calc(100vw-32px)] rounded-[20px] border border-slate-100 bg-white p-5 shadow-[0_24px_60px_-12px_rgba(18,54,163,0.28)] outline-none sm:p-6"
      >
        <div className="mb-3.5 flex items-center justify-between gap-3 sm:mb-4">
          <div className="flex items-center gap-2.5">
            <TourProgressDots total={totalSteps} current={step} />
            <span className="text-[12px] font-medium text-slate-400">
              {step}/{totalSteps}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={t('cab.tour.close', 'إغلاق')}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <h3 className="mb-1.5 text-[16px] font-bold leading-snug tracking-tight text-slate-900 sm:text-[18px]">{title}</h3>
        <p className="mb-4 text-[13px] font-normal leading-relaxed text-slate-500 sm:mb-5 sm:text-[13.5px]">{description}</p>
        <div className="border-t border-slate-100 pt-3.5" />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="shrink-0 cursor-pointer text-[12.5px] font-medium text-slate-400 transition-colors hover:text-slate-700 sm:text-[13px]"
          >
            {t('cab.tour.skip', 'تخطي الجولة')}
          </button>
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="cursor-pointer whitespace-nowrap rounded-xl border border-primary px-3.5 py-1.5 text-[12.5px] font-semibold text-primary transition-colors hover:bg-primary-subtle sm:text-[13px]"
              >
                {t('cab.tour.back', 'السابق')}
              </button>
            )}
            <button
              type="button"
              onClick={onNext}
              className="cursor-pointer whitespace-nowrap rounded-xl bg-primary px-4 py-1.5 text-[12.5px] font-semibold text-white shadow-md shadow-primary/20 transition-all hover:bg-primary-hover active:scale-95 active:bg-primary-active sm:px-5 sm:text-[13px]"
            >
              {nextLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
