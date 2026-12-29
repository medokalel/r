import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { FormLabel } from '@/components/ui/FormField'
import { SelectField } from '@/components/ui/Select'
import { TextField, Textarea } from '@/components/ui/TextField'
import { createCertificationCycle, getCertificationCycles, type CertificationCycle } from '@/lib/api/cabCertificationApi'
import { listAllCabAuditClients } from '@/lib/api/clientRegistrationApi'
import { cabManageCertificationCyclePath } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const iso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '')

/**
 * "New certification cycle". A certificate issued in iCASCO got its cycle when it was issued, so that one is opened;
 * a certificate migrated from another system is registered here.
 */
export function NewCycleDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (cycle: CertificationCycle) => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [origin, setOrigin] = useState<'issued' | 'migrated'>('issued')
  const [issued, setIssued] = useState<CertificationCycle[] | null>(null)
  const [issuedId, setIssuedId] = useState('')
  const picked = issued?.find((cycle) => cycle.id === issuedId)
  const nextAudit = picked?.stages.find((stage) => stage.status === 'upcoming')
  const [clients, setClients] = useState<{ value: string; label: string }[] | null>(null)
  const [f, setF] = useState({ clientId: '', standard: '', number: '', scope: '', type: 'initial', initialDate: null as Date | null, notes: '' })
  const [issueDate, setIssueDate] = useState<Date | null>(null)
  const [expiryDate, setExpiryDate] = useState<Date | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))

  useEffect(() => {
    listAllCabAuditClients()
      .then((items) => setClients(items.map((c) => ({ value: c.id, label: c.name }))))
      .catch(() => setClients([]))
    getCertificationCycles()
      .then((cycles) => setIssued(cycles.filter((cycle) => !cycle.migrated)))
      .catch(() => {
        setIssued([])
        setError(t('errors.generic', 'Something went wrong.'))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const datesInvalid = !!issueDate && !!expiryDate && expiryDate <= issueDate
  const valid = f.clientId && f.standard.trim().length >= 2 && f.number.trim().length >= 3 && f.scope.trim().length >= 3 && issueDate && expiryDate && !datesInvalid

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      const cycle = await createCertificationCycle({
        type: f.type as 'initial' | 'recertification',
        initialCertificationDate: iso(f.initialDate) || undefined,
        notes: f.notes.trim() || undefined,
        certificate: { organizationId: f.clientId, standard: f.standard.trim(), certificateNumber: f.number.trim(), scope: f.scope.trim(), issueDate: iso(issueDate), expiryDate: iso(expiryDate) },
      })
      toast.success(t('cab.certification.newCycleDialog.created', 'Certification cycle {{code}} created.', { code: cycle.cycleId }))
      onCreated(cycle)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('errors.generic', 'Something went wrong.'))
      setBusy(false)
    }
  }

  const tab = (value: typeof origin, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={origin === value}
      onClick={() => setOrigin(value)}
      className={cn('flex-1 rounded-[8px] px-3 py-2 text-[14px] font-medium', origin === value ? 'bg-primary text-white' : 'text-neutral-600 hover:text-primary')}
    >
      {label}
    </button>
  )
  return (
    <Dialog.Root open onOpenChange={(open) => !open && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        {/* the date pickers render outside the dialog; clicking them must not count as clicking away */}
        <Dialog.Content onInteractOutside={(e) => (e.target as HTMLElement).closest?.('[data-datepicker-popover]') && e.preventDefault()} className="fixed start-1/2 top-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(720px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[var(--radius-md)] bg-white shadow-xl focus:outline-none rtl:translate-x-1/2">
          <div className="overflow-y-auto p-6">
            <Dialog.Title className="text-[20px] font-semibold text-neutral-900">{t('cab.certification.newCycleDialog.title', 'New certification cycle')}</Dialog.Title>
            <Dialog.Description className="mt-3 text-[14px] leading-[1.7] text-neutral-600">
              {t('cab.certification.newCycleDialog.description', 'A certificate issued here gets its 3-year cycle by itself: choose it to open that cycle. For a certificate from another system, fill in its details to start a cycle.')}
            </Dialog.Description>

            <div role="radiogroup" className="mt-4 flex gap-1 rounded-[10px] border border-neutral-100 p-1">
              {tab('issued', t('cab.certification.newCycleDialog.existing', 'Issued certificate'))}
              {tab('migrated', t('cab.certification.newCycleDialog.migrated', 'Migrated certificate'))}
            </div>

            {origin === 'issued' ? (
              <div className="mt-5">
                {issued?.length === 0 && !error ? (
                  <p className="text-[14px] text-neutral-500">{t('cab.certification.newCycleDialog.noneIssued', 'No certificate has been issued in iCASCO yet.')}</p>
                ) : (
                  <SelectField
                    label={t('cab.certification.newCycleDialog.certificate', 'Certificate')}
                    required
                    value={issuedId}
                    placeholder={issued === null ? t('common.loading', 'Loading…') : t('cab.certification.newCycleDialog.pickCertificate', 'Select a certificate')}
                    options={(issued ?? []).map((cycle) => ({ value: cycle.id, label: `${cycle.certificateNumber} · ${cycle.clientName} · ${cycle.certificateStandard}` }))}
                    onChange={setIssuedId}
                  />
                )}
                {picked ? (
                  <dl className="mt-4 grid grid-cols-1 gap-4 rounded-[12px] bg-[#f9fafc] p-4 sm:grid-cols-2">
                    {[
                      [t('cab.certification.table.cycleId', 'Cycle ID'), picked.cycleId],
                      [t('cab.certification.fields.cycleStatus', 'Cycle status'), picked.lifecycleStatusLabel],
                      [t('cab.certification.newCycleDialog.period', 'Cycle period'), `${picked.cycleStartDate} – ${picked.cycleEndDate}`],
                      [t('cab.certification.newCycleDialog.nextAudit', 'Next audit'), nextAudit ? `${nextAudit.label} · ${nextAudit.date}` : '—'],
                    ].map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-[12px] text-neutral-500">{label}</dt>
                        <dd className="mt-0.5 break-words text-[14px] font-semibold text-neutral-900">{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <SelectField
                    label={t('cab.certification.newCycleDialog.client', 'Client')}
                    required
                    value={f.clientId}
                    placeholder={clients === null ? t('common.loading', 'Loading…') : t('cab.certification.newCycleDialog.pickClient', 'Select a client')}
                    options={clients ?? []}
                    onChange={(v) => set('clientId', v)}
                  />
                </div>
                <TextField label={t('cab.certification.newCycleDialog.standard', 'Standard')} required placeholder="ISO 9001:2015" maxLength={200} value={f.standard} onChange={(e) => set('standard', e.target.value)} />
                <TextField label={t('cab.certification.newCycleDialog.number', 'Certificate number')} required maxLength={100} value={f.number} onChange={(e) => set('number', e.target.value)} />
                <div>
                  <FormLabel required>{t('cab.certification.newCycleDialog.issueDate', 'Issue date')}</FormLabel>
                  <DatePicker value={issueDate} onChange={setIssueDate} />
                </div>
                <div>
                  <FormLabel required>{t('cab.certification.newCycleDialog.expiryDate', 'Expiry date')}</FormLabel>
                  <DatePicker value={expiryDate} onChange={setExpiryDate} />
                </div>
                <p className="text-[12px] text-neutral-500 sm:col-span-2">{t('cab.certification.newCycleDialog.pastAudits', 'The cycle runs from the issue date. Surveillance audits that were due before today count as done in the other system.')}</p>
                {datesInvalid ? <p className="text-[12px] text-error-600 sm:col-span-2">{t('cab.certification.newCycleDialog.datesInvalid', 'The expiry date must be after the issue date.')}</p> : null}
                <div className="sm:col-span-2">
                  <FormLabel required>{t('cab.certification.newCycleDialog.scope', 'Certified scope')}</FormLabel>
                  <Textarea rows={3} maxLength={5000} value={f.scope} onChange={(e) => set('scope', e.target.value)} />
                </div>
                <SelectField
                  label={t('cab.certification.newCycleDialog.type', 'Cycle type')}
                  value={f.type}
                  options={[
                    { value: 'initial', label: t('cab.certification.newCycleDialog.typeInitial', 'Initial certification') },
                    { value: 'recertification', label: t('cab.certification.newCycleDialog.typeRecertification', 'Recertification') },
                  ]}
                  onChange={(v) => set('type', v)}
                />
                <div>
                  <FormLabel>{t('cab.certification.newCycleDialog.initialDate', 'Initial certification date')}</FormLabel>
                  <DatePicker value={f.initialDate} onChange={(d) => set('initialDate', d)} />
                </div>
                <div className="sm:col-span-2">
                  <FormLabel>{t('cab.certification.newCycleDialog.notes', 'Notes')}</FormLabel>
                  <Textarea rows={2} maxLength={2000} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
                </div>
              </div>
            )}
            {error ? <p role="alert" className="mt-4 text-[13px] text-error-600">{error}</p> : null}
          </div>
          <div className="flex justify-end gap-3 border-t border-neutral-100 px-6 py-4">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClose}>{t('common.cancel', 'Cancel')}</Button>
            {origin === 'issued' ? (
              <Button type="button" variant="primary" size="sm" disabled={!picked} onClick={() => picked && navigate(cabManageCertificationCyclePath(picked.id))}>{t('cab.certification.newCycleDialog.open', 'Open cycle')}</Button>
            ) : (
              <Button type="button" variant="primary" size="sm" disabled={busy || !valid} onClick={() => void submit()}>{t('cab.certification.newCycleDialog.create', 'Create cycle')}</Button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
