import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ArrowRight2, CloseCircle } from 'iconsax-reactjs'
import { SelectDropdownIcon } from '@/components/ui/SelectDropdownIcon'
import { fieldTextClassName } from '@/components/ui/fieldStyles'
import { WesternDigits } from '@/components/WesternDigits'
import { useDirection } from '@/context/DirectionContext'
import { cn } from '@/lib/utils'

/**
 * Options may be plain strings (value === label) or explicit value/label pairs.
 * `searchText` adds extra words a search should match even when they are not in
 * the visible label (e.g. the English name of an Arabic label, or a bare code).
 * `group` puts an option under one of the `groups`; `cluster` is a heading above the rows that share it.
 */
interface MultiSelectItem {
  value: string
  label: string
  searchText?: string
  group?: string
  cluster?: string
}
type MultiSelectOption = string | MultiSelectItem

function normalizeOption(option: MultiSelectOption): MultiSelectItem {
  return typeof option === 'string' ? { value: option, label: option } : option
}

/**
 * Folds away what makes typed search brittle: case, Arabic diacritics, the
 * different alef/ya/ta-marbuta spellings, and Arabic-Indic digits. So typing
 * "احصاء" finds "الإحصاء" and "3" finds "٣".
 */
export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0640/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, ' ')
    .trim()
}

interface MultiSelectProps {
  /** Currently selected values, rendered as removable tags in the trigger. */
  tags: string[]
  options: MultiSelectOption[]
  onChange: (tags: string[]) => void
  placeholder?: string
  className?: string
  /**
   * 'wrapped' (default): compact pills that wrap inline, e.g. Accreditation
   * Body Name. 'stacked': each selection takes its own full-width row, e.g.
   * the CAB Type accreditation-scopes picker.
   */
  layout?: 'wrapped' | 'stacked'
  /** Adds a filter input above the option list, for long option lists. */
  searchable?: boolean
  searchPlaceholder?: string
  /** Shows selected values without opening the dropdown or allowing edits. */
  readOnly?: boolean
  /** Adds a "Select all" row (of the rows the search leaves); everything selected shows as one tag. */
  selectAll?: boolean
  /** Expandable categories: ticking one ticks its options. Only options are ever in `tags`. */
  groups?: { value: string; label: string }[]
}

/** true, false, or 'indeterminate' when only some of the values are selected. */
const checkedOf = (values: string[], tags: string[]) => {
  const count = values.filter((value) => tags.includes(value)).length
  return count === 0 ? false : count === values.length ? true : 'indeterminate'
}

const rowClassName = cn(
  fieldTextClassName,
  'flex cursor-pointer select-none items-center gap-3 rounded-[var(--radius-xs)] px-3 py-2 text-neutral-900 outline-none',
  'data-[highlighted]:bg-neutral-50'
)

const footerActionClassName =
  'cursor-pointer rounded-[var(--radius-xs)] px-2 py-1 outline-none data-[highlighted]:bg-neutral-100'

function CheckRow({ checked, label, count, className, onToggle }: {
  checked: boolean | 'indeterminate'
  label: string
  count?: string
  className?: string
  onToggle: () => void
}) {
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}
      onSelect={(event) => {
        event.preventDefault()
        onToggle()
      }}
      className={cn(rowClassName, checked === true && 'bg-primary-subtle', className)}
    >
      <span
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded border text-[10px] leading-none',
          checked ? 'border-primary bg-primary text-white' : 'border-neutral-300 bg-white'
        )}
        aria-hidden
      >
        {checked === true ? '✓' : checked ? '–' : ''}
      </span>
      <span className="min-w-0 flex-1">
        <WesternDigits>{label}</WesternDigits>
      </span>
      {count && (
        <span dir="ltr" className="shrink-0 text-[12px] text-neutral-500">
          {count}
        </span>
      )}
    </DropdownMenu.CheckboxItem>
  )
}

/**
 * Multi-select dropdown: shows chosen values as removable chips in the trigger
 * and a checkbox-style checklist in the popover.
 */
export function MultiSelect({
  tags,
  options,
  onChange,
  placeholder,
  className,
  layout = 'wrapped',
  searchable = true,
  searchPlaceholder,
  readOnly = false,
  selectAll = false,
  groups = [],
}: MultiSelectProps) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const [query, setQuery] = useState('')
  const [openGroups, setOpenGroups] = useState<string[]>([])
  const allItems = options.map(normalizeOption)
  const effectiveSearchPlaceholder = searchPlaceholder ?? t('common.search')
  const needle = normalizeSearchText(query)
  const groupLabel = (value?: string) => groups.find((group) => group.value === value)?.label ?? ''
  const items = searchable
    ? allItems.filter((item) => normalizeSearchText(`${item.label} ${item.searchText ?? ''} ${groupLabel(item.group)}`).includes(needle))
    : allItems
  const labelFor = (value: string) => allItems.find((option) => option.value === value)?.label ?? value
  const remove = (values: string[]) => onChange(tags.filter((tag) => !values.includes(tag)))
  const toggle = (values: string[]) =>
    checkedOf(values, tags) === true ? remove(values) : onChange([...new Set([...tags, ...values])])
  const toggleOpen = (group: string) =>
    setOpenGroups((open) => (open.includes(group) ? open.filter((value) => value !== group) : [...open, group]))
  const countOf = (values: string[]) => `${values.filter((value) => tags.includes(value)).length}/${values.length}`

  // A full category, or the full list, is one tag; its values are all still in `tags`.
  const full = [
    ...(selectAll ? [{ key: '*', label: '', values: allItems.map((item) => item.value) }] : []),
    ...groups.map((group) => ({
      key: `group:${group.value}`,
      label: group.label,
      values: allItems.filter((item) => item.group === group.value).map((item) => item.value),
    })),
  ].filter(({ values }) => values.length > 1 && checkedOf(values, tags) === true)
  const merged = full[0]?.key === '*' ? [full[0]] : full
  const chips = [
    ...merged.map(({ key, label, values }) => {
      const all = t('common.allCount', { count: values.length })
      return { key, label: label ? `${label} (${all})` : all, values }
    }),
    ...tags
      .filter((tag) => !merged.some(({ values }) => values.includes(tag)))
      .map((tag) => ({ key: tag, label: labelFor(tag), values: [tag] })),
  ]
  const stacked = layout === 'stacked'

  if (readOnly) {
    return (
      <div
        className={cn(
          'relative flex w-full items-center rounded-[var(--radius-sm)] border border-neutral-200 bg-neutral-50 ps-3 text-start',
          stacked ? 'min-h-12 flex-col gap-2 py-2.5 pe-3' : 'min-h-12 gap-3 py-2 pe-3',
          className
        )}
      >
        {stacked ? (
          tags.length === 0 ? (
            placeholder && (
              <span className="text-[16px] font-light leading-[1.6] text-neutral-500">{placeholder}</span>
            )
          ) : (
            tags.map((tag) => (
              <span
                key={tag}
                className={cn(
                  'flex w-full items-center rounded-[var(--radius-sm)] bg-primary-subtle px-3 py-2.5',
                  fieldTextClassName,
                  'text-neutral-700'
                )}
              >
                <WesternDigits>{labelFor(tag)}</WesternDigits>
              </span>
            ))
          )
        ) : (
          <div className="flex flex-1 flex-wrap gap-3">
            {tags.length === 0 && placeholder && (
              <span className="text-[16px] font-light leading-[1.6] text-neutral-500">{placeholder}</span>
            )}
            {tags.map((tag) => (
              <span
                key={tag}
                className={cn(
                  'inline-flex items-center rounded-[var(--radius-sm)] bg-[#f3f6fd] px-2.5 py-1.5',
                  fieldTextClassName,
                  'text-neutral-600'
                )}
              >
                <WesternDigits>{labelFor(tag)}</WesternDigits>
              </span>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <DropdownMenu.Root dir={dir} onOpenChange={(open) => !open && setQuery('')}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(
            // Stable hook so a surrounding theme (e.g. the CAB setup wizard) can restyle the trigger.
            'multiselect-trigger',
            'relative flex w-full items-center rounded-[var(--radius-sm)] border border-neutral-200 bg-white ps-3 text-start',
            'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 focus-visible:border-blue-500',
            stacked ? 'min-h-12 flex-col gap-2 py-2.5 pe-8' : 'min-h-12 gap-3 py-2 pe-3',
            className
          )}
        >
          {stacked ? (
            tags.length === 0 ? (
              <span className="flex w-full items-center justify-between">
                {placeholder && (
                  <span className="text-[16px] font-light leading-[1.6] text-neutral-500">
                    {placeholder}
                  </span>
                )}
                <SelectDropdownIcon className="shrink-0 text-neutral-900" />
              </span>
            ) : (
              <>
                {chips.map((chip) => (
                  <span
                    key={chip.key}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-primary-subtle px-3 py-2.5',
                      fieldTextClassName,
                      'text-neutral-700'
                    )}
                  >
                    <WesternDigits>{chip.label}</WesternDigits>
                    <span
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        e.preventDefault()
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        remove(chip.values)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation()
                          remove(chip.values)
                        }
                      }}
                      className="flex shrink-0 cursor-pointer items-center justify-center text-primary"
                      aria-label={`${t('common.remove')} ${chip.label}`}
                    >
                      <CloseCircle size={20} variant="Linear" />
                    </span>
                  </span>
                ))}
                <SelectDropdownIcon className="absolute end-3 top-3 shrink-0 text-neutral-900" />
              </>
            )
          ) : (
            <>
              <div className="flex flex-1 flex-wrap gap-3">
                {tags.length === 0 && placeholder && (
                  <span className="text-[16px] font-light leading-[1.6] text-neutral-500">{placeholder}</span>
                )}
                {chips.map((chip) => (
                  <span
                    key={chip.key}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-[#f3f6fd] px-2.5 py-1.5',
                      fieldTextClassName,
                      'text-neutral-600'
                    )}
                  >
                    <WesternDigits>{chip.label}</WesternDigits>
                    <span
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        e.preventDefault()
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        remove(chip.values)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation()
                          remove(chip.values)
                        }
                      }}
                      className="flex shrink-0 cursor-pointer items-center justify-center text-primary"
                    aria-label={`${t('common.remove')} ${chip.label}`}
                    >
                      <CloseCircle size={16} variant="Linear" />
                    </span>
                  </span>
                ))}
              </div>
              <SelectDropdownIcon className="shrink-0 text-neutral-900" />
            </>
          )}
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={cn('z-50 flex max-h-80 min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[var(--radius-sm)] border border-neutral-200 bg-white shadow-lg', selectAll && 'w-[var(--radix-dropdown-menu-trigger-width)]')}
          sideOffset={4}
          align="start"
        >
          {searchable && (
            <div className="border-b border-neutral-100 p-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  // Arrow keys move the highlight into the option list; every other key
                  // (typing, space, backspace) stays in the input.
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    const menu = e.currentTarget.closest('[role="menu"]')
                    const entries = menu ? Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')) : []
                    const target = e.key === 'ArrowDown' ? entries[0] : entries[entries.length - 1]
                    if (target) {
                      e.preventDefault()
                      target.focus()
                    }
                    return
                  }
                  e.stopPropagation()
                }}
                placeholder={effectiveSearchPlaceholder}
                className={cn(
                  fieldTextClassName,
                  'w-full rounded-[var(--radius-xs)] border border-neutral-200 px-3 py-2 font-light outline-none focus:border-blue-500'
                )}
              />
            </div>
          )}
          {selectAll && items.length > 1 && (
            <div className="border-b border-neutral-100 p-1">
              <CheckRow
                checked={checkedOf(items.map((item) => item.value), tags)}
                label={t('common.selectAll')}
                count={countOf(items.map((item) => item.value))}
                className="font-medium"
                onToggle={() => toggle(items.map((item) => item.value))}
              />
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto p-1">
          {items.length === 0 && (
            <p className="px-3 py-4 text-center text-[13px] text-neutral-400">
              {t('common.noResults', 'No results found')}
            </p>
          )}
          {items.map((option, index) => {
            const previous = items[index - 1]
            const inGroup = option.group ? items.filter((item) => item.group === option.group).map((item) => item.value) : []
            const open = !option.group || needle !== '' || openGroups.includes(option.group)
            return (
              <Fragment key={option.value}>
                {option.cluster && option.cluster !== previous?.cluster && (
                  <DropdownMenu.Label className="px-3 pb-1 pt-3 text-[12px] font-semibold text-neutral-500">
                    {option.cluster}
                  </DropdownMenu.Label>
                )}
                {option.group && option.group !== previous?.group && (
                  <div className="flex items-stretch">
                    <DropdownMenu.Item
                      disabled={needle !== ''}
                      onSelect={(event) => {
                        event.preventDefault()
                        toggleOpen(option.group!)
                      }}
                      aria-expanded={open}
                      aria-label={t('common.showItemsOf', { name: groupLabel(option.group) })}
                      className="flex w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-neutral-600 outline-none data-[highlighted]:bg-neutral-50"
                    >
                      <ArrowRight2 size={14} className={cn('transition-transform', open ? 'rotate-90' : 'rtl:rotate-180')} aria-hidden />
                    </DropdownMenu.Item>
                    <CheckRow
                      checked={checkedOf(inGroup, tags)}
                      label={groupLabel(option.group)}
                      count={countOf(inGroup)}
                      className="min-w-0 flex-1"
                      onToggle={() => {
                        if (checkedOf(inGroup, tags) !== true && !open) toggleOpen(option.group!)
                        toggle(inGroup)
                      }}
                    />
                  </div>
                )}
                {open && (
                  <CheckRow
                    checked={tags.includes(option.value)}
                    label={option.label}
                    className={option.group ? 'ms-14' : groups.length > 0 ? 'ms-8' : undefined}
                    onToggle={() => toggle([option.value])}
                  />
                )}
              </Fragment>
            )
          })}
          </div>
          {selectAll && (
            <div className="flex items-center gap-2 border-t border-neutral-100 px-3 py-1.5 text-[12px]">
              <span className="flex-1 text-neutral-500" role="status">
                {t('common.selectedCount', { count: tags.length })}
              </span>
              <DropdownMenu.Item
                disabled={tags.length === 0}
                onSelect={(event) => {
                  event.preventDefault()
                  onChange([])
                }}
                className={cn(footerActionClassName, 'text-neutral-600 data-[disabled]:cursor-default data-[disabled]:opacity-40')}
              >
                {t('common.clearSelection')}
              </DropdownMenu.Item>
              <DropdownMenu.Item className={cn(footerActionClassName, 'font-medium text-primary')}>
                {t('common.closeList')}
              </DropdownMenu.Item>
            </div>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}