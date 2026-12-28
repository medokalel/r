import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabLayout } from '@/components/layout/CabLayout'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { getActivityLog, type ActivityEntry } from '@/lib/api/memberApi'
import { roleNames } from '@/lib/subscription/access'

const th = 'px-4 py-3 text-start text-[13px] font-semibold text-neutral-600'

/** Who did what in this CAB, with the role they did it in: the main account's and an Admin's page. */
export function CabActivityLogPage() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const [tries, setTries] = useState(0)
  const [log, setLog] = useState<{ items: ActivityEntry[]; pages: number } | 'failed' | null>(null)

  useEffect(() => {
    let active = true
    getActivityLog(page).then((next) => active && setLog(next), () => active && setLog('failed'))
    return () => {
      active = false
    }
  }, [page, tries])

  const module = (code: string) => (i18n.exists(`subscription.modules.${code}`) ? t(`subscription.modules.${code}`) : t('memberAccess.activity.general'))

  return (
    <CabLayout>
      <CabHeader title={t('memberAccess.activity.title')} />
      <main className="flex flex-1 flex-col gap-5 overflow-auto p-4 sm:p-6">
        <div>
          <h1 className="text-[28px] font-bold leading-tight text-neutral-900">{t('memberAccess.activity.title')}</h1>
          <p className="mt-1 text-[14px] text-neutral-500">{t('memberAccess.activity.subtitle')}</p>
        </div>
        {log === 'failed' ? (
          <ErrorState onRetry={() => setTries(tries + 1)} />
        ) : !log ? (
          <p role="status" className="text-[14px] text-neutral-500">{t('common.loading')}</p>
        ) : !log.items.length ? (
          <p className="text-[14px] text-neutral-500">{t('memberAccess.activity.empty')}</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-[16px] border border-[#ececec] bg-white">
              <table className="w-full min-w-[760px] border-collapse">
                <thead className="border-b border-[#ececec] bg-[#fafafa]">
                  <tr>
                    {['when', 'who', 'what', 'where', 'record'].map((column) => <th key={column} scope="col" className={th}>{t(`memberAccess.activity.columns.${column}`)}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0f0] text-[14px] text-neutral-800">
                  {log.items.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-neutral-600"><bdi>{new Date(entry.createdAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })}</bdi></td>
                      <td className="px-4 py-3">
                        <bdi className="font-medium text-neutral-900">{entry.name}</bdi>
                        <span className="block text-[12px] text-neutral-500">{entry.roles[0] === 'MAIN_ACCOUNT' ? t('memberAccess.activity.mainAccount') : roleNames(t, entry.roles)}</span>
                      </td>
                      <td className="px-4 py-3">{t(`memberAccess.activity.actions.${entry.action}`)}</td>
                      <td className="px-4 py-3">{module(entry.module)}</td>
                      <td className="px-4 py-3"><bdi>{entry.target || '—'}</bdi></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {log.pages > 1 && (
              <nav className="flex items-center justify-between gap-3" aria-label={t('memberAccess.activity.title')}>
                <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('memberAccess.activity.newer')}</Button>
                <span className="text-[13px] text-neutral-600">{t('memberAccess.activity.page', { page, pages: log.pages })}</span>
                <Button type="button" variant="outline" disabled={page >= log.pages} onClick={() => setPage(page + 1)}>{t('memberAccess.activity.older')}</Button>
              </nav>
            )}
          </>
        )}
      </main>
    </CabLayout>
  )
}
