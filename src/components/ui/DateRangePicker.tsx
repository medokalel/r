import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { CalendarIcon } from '@/components/icons'
import { cn } from '@/lib/utils'
import { fieldInputClassName, fieldHeightClassName } from '@/components/ui/fieldStyles'
import { formatDisplayDate } from '@/components/ui/DatePicker'
import { CalendarGrid } from '@/components/ui/CalendarGrid'
import { today as cabToday } from '@/lib/timeZone'

export interface DateRange {
  from: Date | null
  to: Date | null
}

interface DateRangePickerProps {
  value: DateRange
  onChange: (range: DateRange) => void
  placeholder?: string
  className?: string
  disabled?: boolean
}

function isSameDay(a: Date, b: Date) {
  return a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
}

function isBetween(date: Date, from: Date, to: Date) {
  const t = date.getTime()
  return t > Math.min(from.getTime(), to.getTime()) && t < Math.max(from.getTime(), to.getTime())
}

/**
 * Single-field "from - to" range picker. No range-capable component existed
 * yet, so this is new — but it's built entirely on the shared `CalendarGrid`
 * (same one `DatePicker` uses) so the popover stays visually identical to
 * every other date field in the app.
 */
export function DateRangePicker({ value, onChange, placeholder, className, disabled }: DateRangePickerProps) {
  const { t, i18n } = useTranslation()
  const isRTL = i18n.dir() === 'rtl'
  const displayPlaceholder =
    placeholder ?? (isRTL ? 'من تاريخ - إلى تاريخ' : 'From date - To date')

  const today = cabToday()
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const [activePart, setActivePart] = useState<'from' | 'to'>('from')
  const [hoverDate, setHoverDate] = useState<Date | null>(null)
  const [triggerRect, setTriggerRect] = useState<DOMRect | null>(null)
  const [viewYear, setViewYear] = useState((value.from ?? today).getFullYear())
  const [viewMonth, setViewMonth] = useState((value.from ?? today).getMonth())
  const ref = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node
      const insideTrigger = ref.current?.contains(target)
      const insidePopover = popoverRef.current?.contains(target)
      if (!insideTrigger && !insidePopover) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  useEffect(() => {
    if (!open) return
    function reposition() {
      const rect = ref.current?.getBoundingClientRect()
      if (rect) setTriggerRect(rect)
    }
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    return () => {
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
    }
  }, [open])

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) }
    else setViewMonth(m => m - 1)
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) }
    else setViewMonth(m => m + 1)
  }

  function handleDayClick(date: Date) {
    const { from, to } = value

    if (activePart === 'from' || !from) {
      if (to && activePart === 'from' && date.getTime() <= to.getTime()) {
        onChange({ from: date, to })
      } else {
        onChange({ from: date, to: null })
      }
      setActivePart('to')
      setHoverDate(null)
      return
    }

    // Selecting `to` — normalize so `from` is always the earlier date.
    if (date.getTime() < from.getTime()) {
      onChange({ from: date, to: from })
    } else {
      onChange({ from, to: date })
    }
    setHoverDate(null)
    setActivePart('from')
    setOpen(false)
  }

  const POPOVER_HEIGHT = 480

  function handleOpen() {
    if (disabled) return
    const base = value.from ?? today
    setViewYear(base.getFullYear())
    setViewMonth(base.getMonth())
    setActivePart(value.from && !value.to ? 'to' : 'from')
    setHoverDate(null)
    const rect = ref.current?.getBoundingClientRect()
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom
      setOpenUp(spaceBelow < POPOVER_HEIGHT && rect.top > spaceBelow)
      setTriggerRect(rect)
    }
    setOpen(true)
  }

  const fromLabel = t('common.from', isRTL ? 'من' : 'From')
  const toLabel = t('common.to', isRTL ? 'إلى' : 'To')
  const clearLabel = t('common.clear', isRTL ? 'مسح' : 'Clear')
  const selectDatePlaceholder = isRTL ? 'يوم/شهر/سنة' : 'DD/MM/YYYY'

  const displayValue = value.from
    ? value.to
      ? `${formatDisplayDate(value.from)} - ${formatDisplayDate(value.to)}`
      : `${formatDisplayDate(value.from)} - ...`
    : null

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={handleOpen}
        disabled={disabled}
        aria-haspopup="dialog"
        data-empty={displayValue ? undefined : ''}
        className={cn(
          fieldInputClassName,
          fieldHeightClassName,
          'flex w-full items-center justify-between gap-2 text-start',
          !displayValue && 'text-neutral-400',
          disabled && 'cursor-not-allowed bg-[#efefef] opacity-70'
        )}
      >
        <span className="truncate">{displayValue ?? displayPlaceholder}</span>
        <CalendarIcon className="size-5 shrink-0 text-primary" />
      </button>

      {open && triggerRect && createPortal(
        <div
          ref={popoverRef}
          style={{
            position: 'fixed',
            left: Math.max(8, Math.min(triggerRect.left, window.innerWidth - 348)), // 340 wide, kept on screen
            ...(openUp
              ? { bottom: window.innerHeight - triggerRect.top + 8 }
              : { top: triggerRect.bottom + 8 }),
          }}
          className="z-50 w-[340px] rounded-[var(--radius-md)] border border-neutral-100 bg-white p-4 shadow-[0_8px_32px_rgba(0,0,0,0.12)]"
        >
          <div className="mb-3 grid grid-cols-2 gap-2 border-b border-[#ececec] pb-3">
            <button
              type="button"
              onClick={() => {
                setActivePart('from')
                if (value.from) {
                  setViewYear(value.from.getFullYear())
                  setViewMonth(value.from.getMonth())
                }
              }}
              className={cn(
                'flex flex-col items-start rounded-[8px] border px-2.5 py-1.5 text-start transition-colors',
                activePart === 'from'
                  ? 'border-primary bg-[#f3f6fd] ring-2 ring-primary/15'
                  : 'border-[#e2e2e2] bg-white hover:border-neutral-300',
              )}
            >
              <span className="text-[11px] font-semibold text-neutral-500">{fromLabel}</span>
              <span className={cn('mt-0.5 text-[12px] font-semibold', value.from ? 'text-neutral-900' : 'text-neutral-400')}>
                {value.from ? formatDisplayDate(value.from) : selectDatePlaceholder}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivePart(value.from ? 'to' : 'from')
                if (value.to) {
                  setViewYear(value.to.getFullYear())
                  setViewMonth(value.to.getMonth())
                }
              }}
              className={cn(
                'flex flex-col items-start rounded-[8px] border px-2.5 py-1.5 text-start transition-colors',
                activePart === 'to'
                  ? 'border-primary bg-[#f3f6fd] ring-2 ring-primary/15'
                  : 'border-[#e2e2e2] bg-white hover:border-neutral-300',
              )}
            >
              <span className="text-[11px] font-semibold text-neutral-500">{toLabel}</span>
              <span className={cn('mt-0.5 text-[12px] font-semibold', value.to ? 'text-neutral-900' : 'text-neutral-400')}>
                {value.to ? formatDisplayDate(value.to) : selectDatePlaceholder}
              </span>
            </button>
          </div>

          <div onMouseLeave={() => setHoverDate(null)}>
            <CalendarGrid
              viewYear={viewYear}
              viewMonth={viewMonth}
              onPrevMonth={prevMonth}
              onNextMonth={nextMonth}
              onDayClick={handleDayClick}
              isDaySelected={(date) =>
                (!!value.from && isSameDay(date, value.from)) || (!!value.to && isSameDay(date, value.to))
              }
              isToday={(date) => isSameDay(date, today)}
              dayClassName={(date) => {
                const rangeEnd = value.to ?? (activePart === 'to' ? hoverDate : null)
                return value.from && rangeEnd && isBetween(date, value.from, rangeEnd)
                  ? 'rounded-none bg-primary/10'
                  : undefined
              }}
            />
          </div>

          {(value.from || value.to) && (
            <div className="mt-3 flex items-center justify-end border-t border-[#ececec] pt-2.5">
              <button
                type="button"
                onClick={() => {
                  onChange({ from: null, to: null })
                  setActivePart('from')
                  setHoverDate(null)
                }}
                className="text-[12px] font-semibold text-primary hover:underline"
              >
                {clearLabel}
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  )
}