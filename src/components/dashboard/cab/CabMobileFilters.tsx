import { useTranslation } from 'react-i18next'
import { AppIcon, FilterFunnelIcon, SearchIcon } from '@/components/icons'
import { useScrollLock } from '@/components/ui/ScrollLock'

interface CabMobileFiltersProps {
  search: {
    value: string
    onChange: (value: string) => void
    placeholder: string
    label: string
  }
  /** Number of filters applied from the sheet. Search is inline, so it is not counted. */
  activeCount: number
  open: boolean
  onOpen: () => void
  onClose: () => void
  /** The register's filter card. On a phone it becomes the sheet; on tablet and up it is the card. */
  children: React.ReactNode
}

/**
 * Phone treatment for a register's filter card: a compact bar with the search field and a Filters
 * button carrying the number of applied filters, plus the card itself as a bottom sheet. The card
 * is passed as children and keeps its desktop markup untouched; `cab-filters-card` in index.css
 * does the sheet positioning below `sm`.
 */
export function CabMobileFilters({
  search,
  activeCount,
  open,
  onOpen,
  onClose,
  children,
}: CabMobileFiltersProps) {
  const { t } = useTranslation()
  useScrollLock(open)

  return (
    <>
      <div className="flex items-center gap-2 sm:hidden">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
            <AppIcon icon={SearchIcon} size={18} />
          </span>
          <input
            type="text"
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder}
            aria-label={search.label}
            className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={onOpen}
          aria-expanded={open}
          className="flex h-11 shrink-0 items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white px-3 text-[14px] font-medium text-neutral-700"
        >
          <AppIcon icon={FilterFunnelIcon} size={18} />
          {t('common.filters')}
          {activeCount > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[55] bg-black/40 sm:hidden"
          onClick={onClose}
          aria-hidden
        />
      )}

      {children}

      {open && (
        <div className="fixed inset-x-0 bottom-0 z-[61] border-t border-[#ececec] bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+12px)] sm:hidden">
          <button
            type="button"
            onClick={onClose}
            className="h-11 w-full rounded-[8px] bg-primary text-[14px] font-semibold text-white"
          >
            {t('common.showResults')}
          </button>
        </div>
      )}
    </>
  )
}
