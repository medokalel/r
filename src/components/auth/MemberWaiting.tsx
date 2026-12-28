import { useTranslation } from 'react-i18next'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { AppIcon, LockIcon } from '@/components/icons'

/** In place of every page while only the CAB's main account can go on: no running plan, no first setup, or too many team members. */
export function MemberWaiting({ ended }: { ended: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-screen flex-col bg-[#fcfcfc]">
      <CabHeader />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-[#e8edfc] text-primary">
          <AppIcon icon={LockIcon} size={30} />
        </span>
        <h1 className="text-[24px] font-bold text-neutral-900">{t(ended ? 'memberAccess.waiting.ended' : 'memberAccess.waiting.title')}</h1>
        <p className="max-w-md text-[15px] leading-relaxed text-neutral-600">{t('memberAccess.waiting.body')}</p>
      </main>
    </div>
  )
}
