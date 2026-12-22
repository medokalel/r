import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface TablePaginationProps {
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  className?: string
  previousLabel?: string
  nextLabel?: string
}

function buildPageItems(page: number, totalPages: number): (number | 'ellipsis-start' | 'ellipsis-end')[] {
  const safeTotal = Math.max(1, totalPages)
  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, index) => index + 1)
  }

  const items: (number | 'ellipsis-start' | 'ellipsis-end')[] = [1]
  const start = Math.max(2, Math.min(page - 1, safeTotal - 4))
  const end = Math.min(safeTotal - 1, Math.max(page + 1, 5))

  if (start > 2) items.push('ellipsis-start')
  for (let current = start; current <= end; current += 1) {
    items.push(current)
  }
  if (end < safeTotal - 1) items.push('ellipsis-end')
  items.push(safeTotal)
  return items
}

export function TablePagination({
  page,
  totalPages,
  onPageChange,
  className,
  previousLabel,
  nextLabel,
}: TablePaginationProps) {
  const { t } = useTranslation()
  const safeTotal = Math.max(1, totalPages)
  const safePage = Math.min(Math.max(1, page), safeTotal)
  const items = buildPageItems(safePage, safeTotal)

  const resolvedPrevious = previousLabel ?? t('dashboard.tasks.previous', 'Previous')
  const resolvedNext = nextLabel ?? t('dashboard.tasks.next', 'Next')

  return (
    <nav
      aria-label={t('common.pagination', 'Pagination')}
      className={cn('flex flex-wrap items-center justify-end gap-1.5 sm:gap-2', className)}
    >
      <button
        type="button"
        disabled={safePage <= 1}
        onClick={() => onPageChange(safePage - 1)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e2e8f5] bg-white px-3.5 text-[13px] font-medium text-neutral-600 transition-colors hover:border-primary hover:bg-[#f3f6fd] hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#e2e8f5] disabled:hover:bg-white disabled:hover:text-neutral-600"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="rtl-flip shrink-0" aria-hidden>
          <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{resolvedPrevious}</span>
      </button>

      {items.map((item) =>
        typeof item === 'string' ? (
          <span
            key={item}
            aria-hidden
            className="flex size-9 items-center justify-center text-[14px] font-medium text-neutral-400 select-none"
          >
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPageChange(item)}
            aria-current={item === safePage ? 'page' : undefined}
            className={cn(
              'flex size-9 items-center justify-center rounded-full text-[13px] font-semibold transition-all tabular-nums',
              item === safePage
                ? 'bg-primary text-white shadow-[0_2px_6px_rgba(18,54,163,0.22)]'
                : 'border border-[#d6e0f5] bg-white text-primary hover:border-primary hover:bg-[#f3f6fd]',
            )}
          >
            {item}
          </button>
        ),
      )}

      <button
        type="button"
        disabled={safePage >= safeTotal}
        onClick={() => onPageChange(safePage + 1)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e2e8f5] bg-white px-3.5 text-[13px] font-medium text-neutral-600 transition-colors hover:border-primary hover:bg-[#f3f6fd] hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#e2e8f5] disabled:hover:bg-white disabled:hover:text-neutral-600"
      >
        <span>{resolvedNext}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="rtl-flip shrink-0" aria-hidden>
          <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </nav>
  )
}
