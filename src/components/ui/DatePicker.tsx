import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { CalendarIcon } from '@/components/icons'
import { cn } from '@/lib/utils'
import { fieldInputClassName, fieldHeightClassName } from '@/components/ui/fieldStyles'
import { CalendarGrid } from '@/components/ui/CalendarGrid'
import { today as cabToday } from '@/lib/timeZone'

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function toDisplay(date: Date) {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`
}

export function formatDisplayDate(date: Date) {
  return toDisplay(date)
}

export function parseDisplayDate(value: string): Date | null {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return null

  const day = Number(match[1])
  const month = Number(match[2]) - 1
  const year = Number(match[3])
  const date = new Date(year, month, day)

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null
  }

  return date
}

function isSameDay(a: Date, b: Date) {
  return a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear()
}

interface DatePickerProps {
  value?: Date | null
  onChange?: (date: Date) => void
  placeholder?: string
  className?: string
  disabled?: boolean
  maxDate?: Date
}

export function DatePicker({ value, onChange, placeholder, className, disabled, maxDate }: DatePickerProps) {
  const { i18n } = useTranslation()
  const isRTL = i18n.dir() === 'rtl'
  const displayPlaceholder = placeholder ?? (isRTL ? 'يوم/شهر/سنة' : 'DD/MM/YYYY')

  const today = cabToday()
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const [triggerRect, setTriggerRect] = useState<DOMRect | null>(null)
  const [viewYear, setViewYear] = useState((value ?? today).getFullYear())
  const [viewMonth, setViewMonth] = useState((value ?? today).getMonth())
  const [internalSelected, setInternalSelected] = useState<Date | null>(value ?? null)
  const ref = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const selected = value === undefined ? internalSelected : value

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node
      const insideTrigger = ref.current?.contains(target)
      const insidePopover = popoverRef.current?.contains(target)
      if (!insideTrigger && !insidePopover) {
        setOpen(false)
      }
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
    setInternalSelected(date)
    onChange?.(date)
    setOpen(false)
  }

  // Approximate rendered popover height: padding + header + day names + 6 week rows
  const POPOVER_HEIGHT = 420

  function handleOpen() {
    if (disabled) return
    const base = selected ?? today
    setViewYear(base.getFullYear())
    setViewMonth(base.getMonth())
    const rect = ref.current?.getBoundingClientRect()
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom
      setOpenUp(spaceBelow < POPOVER_HEIGHT && rect.top > spaceBelow)
      setTriggerRect(rect)
    }
    setOpen(true)
  }

  return (
    <div ref={ref} className={cn('relative', className)}>
      {/* Trigger */}
      <button
        type="button"
        onClick={handleOpen}
        disabled={disabled}
        aria-haspopup="dialog"
        data-empty={selected ? undefined : ''}
        className={cn(
          fieldInputClassName,
          fieldHeightClassName,
          'flex w-full items-center justify-between gap-2 text-start',
          !selected && 'text-neutral-400',
          disabled && 'cursor-not-allowed bg-[#efefef] opacity-70'
        )}
      >
        <span>{selected ? toDisplay(selected) : displayPlaceholder}</span>
        <CalendarIcon className="size-5 shrink-0 text-primary" />
      </button>

      {open && triggerRect && createPortal(
        <div
          ref={popoverRef}
          data-datepicker-popover
          style={{
            position: 'fixed',
            left: triggerRect.left,
            ...(openUp
              ? { bottom: window.innerHeight - triggerRect.top + 8 }
              : { top: triggerRect.bottom + 8 }),
          }}
          className="pointer-events-auto z-[60] w-[340px] rounded-[var(--radius-md)] border border-neutral-100 bg-white p-5 shadow-[0_8px_32px_rgba(0,0,0,0.12)]"
        >
          <CalendarGrid
            viewYear={viewYear}
            viewMonth={viewMonth}
            onPrevMonth={prevMonth}
            onNextMonth={nextMonth}
            onDayClick={handleDayClick}
            isDaySelected={(date) => !!selected && isSameDay(date, selected)}
            isToday={(date) => isSameDay(date, today)}
            isDayDisabled={
              maxDate
                ? (date) => {
                    const end = new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate(), 23, 59, 59, 999)
                    return date.getTime() > end.getTime()
                  }
                : undefined
            }
            renderDayIndicator={(date) =>
              isSameDay(date, today) && !(selected && isSameDay(date, selected)) ? (
                <span className="absolute bottom-1 size-1 rounded-full bg-primary" />
              ) : null
            }
          />
        </div>,
        document.body
      )}
    </div>
  )
}