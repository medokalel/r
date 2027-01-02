import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { FormLabel } from '@/components/ui/FormField'
import { SelectDropdownIcon } from '@/components/ui/SelectDropdownIcon'
import {
  fieldHeightClassName,
  fieldInputClassName,
  fieldTextClassName,
} from '@/components/ui/fieldStyles'
import { useDirection } from '@/context/DirectionContext'
import { cn } from '@/lib/utils'

interface SearchableSelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface SearchableSelectProps {
  value: string
  onChange: (value: string) => void
  options: SearchableSelectOption[]
  /** A long list read only when the dropdown is opened, or to name a chosen value that is not in `options`. */
  moreOptions?: () => Promise<SearchableSelectOption[]>
  placeholder?: string
  searchPlaceholder?: string
  label?: string
  /** Optional control rendered beside the label (e.g. a help button). */
  labelExtra?: ReactNode
  required?: boolean
  disabled?: boolean
  id?: string
  className?: string
}

/**
 * A dropdown with a search input for filtering long option lists (languages,
 * long country/standard lists, etc). Built without an external combobox
 * library, matching the visual language of SelectField.
 */
export function SearchableSelect({
  value,
  onChange,
  options: firstOptions,
  moreOptions,
  placeholder,
  searchPlaceholder,
  label,
  labelExtra,
  required,
  disabled,
  id,
  className,
}: SearchableSelectProps) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const [more, setMore] = useState<SearchableSelectOption[]>([])
  const options = useMemo(() => (more.length ? [...firstOptions, ...more] : firstOptions), [firstOptions, more])
  const wantsMore = Boolean(moreOptions) && !more.length && (open || (value !== '' && !firstOptions.some((option) => option.value === value)))
  useEffect(() => {
    if (!wantsMore) return
    let active = true
    moreOptions?.().then((list) => active && setMore(list))
    return () => {
      active = false
    }
  }, [wantsMore, moreOptions])

  const selected = useMemo(() => options.find((option) => option.value === value), [options, value])
  // Only filter while open, and cap rendering, so very long lists (all cities) don't slow every re-render.
  const filtered = useMemo(() => {
    if (!open) return []
    const needle = query.trim().toLowerCase()
    const exact = options.filter((option) => option.label.toLowerCase().includes(needle))
    if (exact.length > 0) return exact.slice(0, 300)
    // No exact match: every typed word, in any order ("fsms surveillance" finds "FSMS-046-26 · Surveillance 1").
    const words = needle.split(/\s+/)
    return options.filter((option) => words.every((word) => option.label.toLowerCase().includes(word))).slice(0, 300)
  }, [open, options, query])

  useEffect(() => {
    if (!open) return
    // Bring the whole list into view when the field sits near the bottom of the page.
    listRef.current?.scrollIntoView({ block: 'nearest' })
    searchInputRef.current?.focus({ preventScroll: true })
    function onOutsideClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onOutsideClick)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('mousedown', onOutsideClick)
      document.removeEventListener('keydown', onEscape)
    }
  }, [open])

  function selectOption(option: SearchableSelectOption) {
    onChange(option.value)
    setOpen(false)
    setQuery('')
  }

  const field = (
    <div ref={rootRef} className={cn('relative', className)} dir={dir}>
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="listbox"
        data-empty={selected ? undefined : ''}
        aria-expanded={open}
        onClick={() => {
          if (disabled) return
          setOpen((prev) => !prev)
        }}
        className={cn(
          fieldInputClassName,
          fieldHeightClassName,
          'flex w-full items-center justify-between gap-2 font-normal text-start',
          !selected && 'text-neutral-400',
          disabled && 'cursor-not-allowed bg-[#f4f5f7] text-neutral-400',
        )}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <SelectDropdownIcon className="shrink-0 text-neutral-900" />
      </button>

      {open && (
        <div ref={listRef} className="absolute z-50 mt-1 w-full overflow-hidden rounded-sm border border-hairline bg-white shadow-pop">
          <div className="border-b border-neutral-100 p-2">
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className={cn(
                fieldTextClassName,
                'w-full rounded-[var(--radius-xs)] border border-neutral-200 px-3 py-2 font-light outline-none focus:border-blue-500'
              )}
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-2 text-body-3 text-neutral-500">{t('common.noMatches')}</p>
            ) : (
              filtered.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  disabled={option.disabled}
                  onClick={() => selectOption(option)}
                  className={cn(
                    fieldTextClassName,
                    'flex w-full cursor-pointer select-none items-center rounded-[var(--radius-xs)] px-3 py-2 text-start font-light text-neutral-900 outline-none hover:bg-neutral-50 disabled:cursor-not-allowed disabled:text-neutral-400 disabled:hover:bg-transparent',
                    option.value === value && 'bg-primary-subtle'
                  )}
                >
                  {option.label}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )

  if (!label) return field

  return (
    <div className="space-y-2">
      <FormLabel htmlFor={id} required={required} labelExtra={labelExtra}>
        {label}
      </FormLabel>
      {field}
    </div>
  )
}