import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { AppIcon, SearchIcon } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import type { ApplicationOption } from '@/lib/api/cabApplicationRegisterApi'

const PAGE_SIZE = 5

/** Paid applications without an agreement: five at a time, however many wait. */
export function ReadyForAgreement({ items, busy, onPrepare }: { items: ApplicationOption[]; busy: boolean; onPrepare: (applicationId: string) => void }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const query = search.trim().toLowerCase()
  const found = query ? items.filter(({ label }) => label.toLowerCase().includes(query)) : items
  const totalPages = Math.max(1, Math.ceil(found.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)

  return (
    <section data-testid="ready-for-agreement" className="rounded-[16px] border border-[#ececec] bg-white">
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-neutral-900">
            {t('cab.certificationAgreements.ready.title')}
            <span className="rounded-full bg-[#dcfce7] px-2 py-0.5 text-[12px] font-semibold text-[#15803d]">{items.length}</span>
          </h2>
          <p className="mt-0.5 text-[12px] text-neutral-500">{t('cab.certificationAgreements.ready.hint')}</p>
        </div>
        {items.length > PAGE_SIZE && (
          <div className="relative w-full shrink-0 sm:w-[280px]">
            <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
              <AppIcon icon={SearchIcon} size={16} />
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              aria-label={t('cab.certificationAgreements.ready.search')}
              placeholder={t('cab.certificationAgreements.ready.search')}
              className="h-9 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-9 pe-3 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
            />
          </div>
        )}
      </div>

      <ul className="divide-y divide-[#f0f0f0] border-t border-[#f0f0f0]">
        {found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map(({ value, client, code, standards }) => (
          <li key={value} className="grid grid-cols-[1fr_auto] items-center gap-x-3 md:gap-x-4 px-5 py-2 text-[13px] hover:bg-[#f9fafc] md:grid-cols-[2fr_1.5fr_1.5fr_auto]">
            <bdi className="truncate font-medium text-neutral-900" title={client}>{client}</bdi>
            <bdi dir="ltr" className="col-start-1 truncate text-start text-neutral-500 md:col-start-auto">{code}</bdi>
            <bdi className="col-start-1 truncate text-start text-neutral-500 md:col-start-auto" title={standards}>{standards}</bdi>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onPrepare(value)} className="col-start-2 row-span-3 row-start-1 max-md:h-auto max-md:w-[104px] max-md:whitespace-normal max-md:px-2 max-md:py-1.5 md:col-start-auto md:row-span-1 md:row-start-auto">
              {t('cab.certificationAgreements.ready.action')}
            </Button>
          </li>
        ))}
        {found.length === 0 && <li className="px-5 py-6 text-center text-[13px] text-neutral-500">{t('cab.certificationAgreements.ready.none')}</li>}
      </ul>

      {totalPages > 1 && <TablePagination page={current} totalPages={totalPages} onPageChange={setPage} className="border-t border-[#f0f0f0] px-5 py-3" />}
    </section>
  )
}
