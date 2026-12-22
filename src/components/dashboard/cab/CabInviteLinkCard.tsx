import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SsoCopyField } from '@/components/dashboard/cab/sso/SsoCopyField'
import { getCabInviteLink, type CabInviteLink } from '@/lib/api/cabApi'

/** The CAB's permanent registration link: copy it and send it to audit clients. */
export function CabInviteLinkCard() {
  const { t } = useTranslation()
  const [invite, setInvite] = useState<CabInviteLink | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    getCabInviteLink().then((r) => setInvite(r.invite), () => setError(true))
  }, [])

  return (
    <section className="rounded-[var(--radius-md)] border border-[var(--cab-border)] bg-white p-4 sm:p-6">
      <h2 className="text-[16px] font-bold text-[var(--cab-ink)]">{t('cab.companyProfile.invite.title')}</h2>
      <p className="mt-1 text-[14px] text-[var(--cab-muted)]">{t('cab.companyProfile.invite.hint')}</p>
      {invite && (
        <div className="mt-4">
          <SsoCopyField label={t('cab.companyProfile.invite.linkLabel')} value={invite.url} />
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] text-error-500">{t('cab.companyProfile.invite.loadError')}</p>}
    </section>
  )
}
