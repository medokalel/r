import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import {
  listGrantableApplications,
  prepareCertificate,
  type GrantableApplication,
} from '@/lib/api/cabCertificatesApi'
import { cn } from '@/lib/utils'

/**
 * Pick a client, then one of its applications whose decision is a recorded GRANT, and open that
 * application's certificate draft. The list comes from the server, which only returns GRANT decisions.
 */
export function PrepareCertificateDialog({ onClose, onReady }: { onClose: () => void; onReady: (certificateId: string) => void }) {
  const { t } = useTranslation()
  const [items, setItems] = useState<GrantableApplication[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [clientId, setClientId] = useState('')
  const [decisionId, setDecisionId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    listGrantableApplications()
      .then(setItems)
      .catch(() => setLoadFailed(true))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const clients = useMemo(
    () => [...new Map((items ?? []).map((i) => [i.clientId, i.clientName])).entries()].map(([value, label]) => ({ value, label })),
    [items],
  )
  const applications = (items ?? []).filter((i) => i.clientId === clientId)

  const submit = async () => {
    const app = applications.find((a) => a.decisionId === decisionId)
    if (!app || busy) return
    setBusy(true)
    setError('')
    try {
      const certificate = app.certificate ?? (await prepareCertificate(app.applicationId, app.decisionId))
      onReady(certificate.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('cab.certificateRegister.prepareDialog.failed'))
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="prepare-certificate-title" className="w-full max-w-[560px] rounded-[16px] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#eef0f4] pb-4">
          <h3 id="prepare-certificate-title" className="text-[17px] font-bold text-neutral-900">
            {t('cab.certificateRegister.prepareDialog.title')}
          </h3>
          <button type="button" onClick={onClose} aria-label={t('common.cancel')} className="text-[20px] leading-none text-neutral-400 hover:text-neutral-600">
            ×
          </button>
        </div>

        <p className="mt-4 text-[13px] leading-relaxed text-neutral-600">{t('cab.certificateRegister.prepareDialog.body')}</p>

        {items === null && !loadFailed && <p className="mt-6 text-[14px] text-neutral-500">{t('common.loading')}</p>}
        {loadFailed && <p className="mt-6 text-[14px] text-[#dc2626]">{t('cab.certificateRegister.prepareDialog.failed')}</p>}
        {items?.length === 0 && <p className="mt-6 text-[14px] text-neutral-500">{t('cab.certificateRegister.prepareDialog.none')}</p>}

        {items && items.length > 0 && (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">{t('cab.certificateRegister.prepareDialog.client')}</span>
              <SelectField
                value={clientId}
                onChange={(value) => {
                  setClientId(value)
                  setDecisionId('')
                }}
                placeholder={t('cab.certificateRegister.prepareDialog.selectClient')}
                options={clients}
              />
            </div>

            {clientId && (
              <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('cab.certificateRegister.prepareDialog.applications')}>
                <span className="text-[13px] font-semibold text-neutral-700">{t('cab.certificateRegister.prepareDialog.applications')}</span>
                {applications.map((app) => (
                  <button
                    key={app.decisionId}
                    type="button"
                    role="radio"
                    aria-checked={decisionId === app.decisionId}
                    onClick={() => setDecisionId(app.decisionId)}
                    className={cn(
                      'rounded-[8px] border px-4 py-3 text-start transition-colors',
                      decisionId === app.decisionId ? 'border-primary bg-[#e8edfc]/50' : 'border-[#e2e2e2] hover:bg-neutral-50',
                    )}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="text-[14px] font-semibold text-neutral-900" dir="ltr">{app.applicationNumber}{app.auditPlanNumber ? ` · ${t('cab.decisions.specialAudit', { plan: app.auditPlanNumber })}` : ''}</span>
                      <span className="text-[12px] text-neutral-500" dir="ltr">{app.decisionNumber}</span>
                    </span>
                    <span className="mt-0.5 block text-[13px] text-neutral-600">{app.standard}</span>
                    {app.certificate && (
                      <span className="mt-1 block text-[12px] font-medium text-primary" dir="ltr">
                        {app.certificate.certificateNumber} · {t(`cab.certificateRegister.status.${app.certificate.status.toLowerCase()}`)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <p className="mt-4 text-[13px] font-medium text-[#dc2626]" role="alert">{error}</p>}

        <div className="mt-6 flex justify-end gap-3 border-t border-[#eef0f4] pt-4">
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button onClick={() => void submit()} disabled={!decisionId || busy}>
            {busy ? t('common.loading') : t('cab.certificateRegister.prepareDialog.continue')}
          </Button>
        </div>
      </div>
    </div>
  )
}
