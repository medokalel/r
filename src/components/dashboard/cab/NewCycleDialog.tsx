import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { FormLabel } from '@/components/ui/FormField'
import { SelectField } from '@/components/ui/Select'
import { TextField, Textarea } from '@/components/ui/TextField'
import { createCertificationCycle, type CertificationCycle } from '@/lib/api/cabCertificationApi'
import { listAllCabAuditClients } from '@/lib/api/clientRegistrationApi'
import { toast } from '@/lib/toast'

const iso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '')

/**
 * "New certification cycle". Certificates issued in iCASCO get their cycle automatically, so only a certificate
 * migrated from another system can be registered here.
 */
export function NewCycleDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (cycle: CertificationCycle) => void }) {
  const { t } = useTranslation()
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

  const tab = 'flex-1 rounded-[8px] px-3 py-2 text-[14px] font-medium'
  return (
    <Dialog.Root open onOpenChange={(open) => !open && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        {/* the date pickers render outside the dialog; clicking them must not count as clicking away */}
        <Dialog.Content onInteractOutside={(e) => (e.target as HTMLElement).closest?.('[data-datepicker-popover]') && e.preventDefault()} className="fixed start-1/2 top-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(720px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[var(--radius-md)] bg-white shadow-xl focus:outline-none rtl:translate-x-1/2">
          <div className="overflow-y-auto p-6">
            <Dialog.Title className="text-[20px] font-semibold text-neutral-900">{t('cab.certification.newCycleDialog.title', 'New certification cycle')}</Dialog.Title>
            <Dialog.Description className="mt-3 text-[14px] leading-[1.7] text-neutral-600">
              {t('cab.certification.newCycleDialog.description', 'Cycles open automatically when a certificate is issued. Register one by hand for an issued certificate without a cycle, or for a certificate migrated from another system.')}
            </Dialog.Description>

            <div role="radiogroup" className="mt-4 flex gap-1 rounded-[10px] border border-neutral-100 p-1">
              {/* ponytail: every issued certificate already has a cycle, so this option is always empty; enable it if that ever changes */}
              <button type="button" role="radio" aria-checked={false} disabled title={t('cab.certification.newCycleDialog.allHaveCycle', 'Every issued certificate already has a cycle.')} className={`${tab} cursor-not-allowed text-neutral-400`}>
                {t('cab.certification.newCycleDialog.existing', 'Issued certificate')}
              </button>
              <button type="button" role="radio" aria-checked className={`${tab} bg-primary text-white`}>
                {t('cab.certification.newCycleDialog.migrated', 'Migrated certificate')}
              </button>
            </div>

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
            {error ? <p role="alert" className="mt-4 text-[13px] text-error-600">{error}</p> : null}
          </div>
          <div className="flex justify-end gap-3 border-t border-neutral-100 px-6 py-4">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClose}>{t('common.cancel', 'Cancel')}</Button>
            <Button type="button" variant="primary" size="sm" disabled={busy || !valid} onClick={() => void submit()}>{t('cab.certification.newCycleDialog.create', 'Create cycle')}</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
