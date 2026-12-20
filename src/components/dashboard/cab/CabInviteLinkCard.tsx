import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { SsoCopyField } from '@/components/dashboard/cab/sso/SsoCopyField'
import { getCabInviteLink, regenerateCabInviteLink, type CabInviteLink } from '@/lib/api/cabApi'

/** The CAB's shareable registration link: copy it, send it to audit clients; regenerate once it expires. */
export function CabInviteLinkCard() {
  const { t, i18n } = useTranslation()
  const [invite, setInvite] = useState<CabInviteLink | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setInvite((await getCabInviteLink()).invite)
    } catch {
      setError(t('cab.companyProfile.invite.loadError'))
    } finally {
      setLoaded(true)
    }
  }, [t])
  useEffect(() => void load(), [load])

  const generate = async () => {
    setBusy(true)
    setError(null)
    try {
      setInvite((await regenerateCabInviteLink()).invite)
    } catch {
      setError(t('cab.companyProfile.invite.saveError'))
    } finally {
      setBusy(false)
    }
  }

  const expires = invite && new Date(invite.expiresAt).toLocaleDateString(i18n.language, { dateStyle: 'long' })

  return (
    <section className="rounded-[var(--radius-md)] border border-[var(--cab-border)] bg-white p-4 sm:p-6">
      <h2 className="text-[16px] font-bold text-[var(--cab-ink)]">{t('cab.companyProfile.invite.title')}</h2>
      <p className="mt-1 text-[14px] text-[var(--cab-muted)]">{t('cab.companyProfile.invite.hint')}</p>

      {loaded && invite && (
        <div className="mt-4 space-y-2">
          <SsoCopyField label={t('cab.companyProfile.invite.linkLabel')} value={invite.url} />
          <p className={invite.expired ? 'text-[13px] font-medium text-error-500' : 'text-[13px] text-[var(--cab-muted)]'}>
            {invite.expired ? t('cab.companyProfile.invite.expired') : t('cab.companyProfile.invite.expires', { date: expires })}
          </p>
        </div>
      )}
      {loaded && !invite && <p className="mt-4 text-[14px] text-[var(--cab-muted)]">{t('cab.companyProfile.invite.none')}</p>}
      {error && <p role="alert" className="mt-3 text-[13px] text-error-500">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" variant={invite?.expired || !invite ? 'primary' : 'secondary'} size="sm" disabled={busy || !loaded} onClick={() => void generate()}>
          {busy ? t('cab.companyProfile.invite.generating') : invite ? t('cab.companyProfile.invite.regenerate') : t('cab.companyProfile.invite.generate')}
        </Button>
        {invite && !invite.expired && <span className="text-[12px] text-[var(--cab-muted)]">{t('cab.companyProfile.invite.regenerateWarn')}</span>}
      </div>
    </section>
  )
}
