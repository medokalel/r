import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  changeCertificateSuspension,
  createCertificateTransfer,
  getCertificationCycleExtras,
  type CertificationCycleExtras,
} from '@/lib/api/cabCertificationApi'
import { sameOriginUploadUrl } from '@/lib/downloadRemoteFile'

export type CycleDetailTab = 'certificateDetails' | 'auditHistory' | 'sites' | 'scope' | 'documents' | 'relatedApplications' | 'transfer' | 'suspension'

const card = 'rounded-[16px] border border-neutral-200 bg-white'
const th = 'px-4 py-3 text-start text-[12px] font-semibold uppercase tracking-[0.04em] text-neutral-500'
const td = 'px-4 py-3 text-[14px] text-neutral-800'
const human = (code: string | null) => (code ? code.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : '—')
const date = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—')

function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className={`${card} px-6 py-10 text-center text-[13px] text-neutral-500`}>{empty}</p>
  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full min-w-[640px]">
        <thead className="border-b border-neutral-100">
          <tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {rows.map((row, i) => (
            <tr key={i}>{row.map((cell, j) => <td key={j} className={td}>{cell ?? '—'}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className={`${card} grid grid-cols-1 gap-x-8 gap-y-5 p-6 sm:grid-cols-2 xl:grid-cols-3`}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-[12px] font-medium text-neutral-500">{label}</dt>
          <dd className="mt-1 text-[14px] font-semibold text-neutral-900">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

const field = 'mt-1 w-full rounded-[10px] border border-neutral-200 px-3 py-2 text-[14px] text-neutral-900'
const button = 'rounded-[10px] bg-primary px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'

/** Small form card: runs `onSubmit`, shows its error, then asks the tab to reload. */
function ActionForm({ title, submitLabel, onSubmit, children }: { title: string; submitLabel: string; onSubmit: () => Promise<unknown>; children: ReactNode }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSubmit()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic', 'Something went wrong.'))
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className={`${card} space-y-4 p-6`}>
      <h3 className="text-[15px] font-semibold text-neutral-900">{title}</h3>
      {children}
      {error ? <p role="alert" className="text-[13px] text-error-500">{error}</p> : null}
      <button type="submit" disabled={busy} className={button}>{submitLabel}</button>
    </form>
  )
}

/** The tabs of the manage-cycle page. One request per cycle, shared by all tabs. */
export function CycleDetailTabs({ cycleId, tab }: { cycleId: string; tab: CycleDetailTab }) {
  const { t } = useTranslation()
  const [state, setState] = useState<{ id: string; data: CertificationCycleExtras | null; failed: boolean } | null>(null)
  const [reloads, setReloads] = useState(0)
  const [form, setForm] = useState({ reason: '', title: '', direction: 'TRANSFER_IN', body: '', details: '' })
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const done = () => {
    setForm({ reason: '', title: '', direction: 'TRANSFER_IN', body: '', details: '' })
    setState(null)
    setReloads((n) => n + 1)
  }

  useEffect(() => {
    let alive = true
    getCertificationCycleExtras(cycleId)
      .then((data) => alive && setState({ id: cycleId, data, failed: false }))
      .catch(() => alive && setState({ id: cycleId, data: null, failed: true }))
    return () => {
      alive = false
    }
  }, [cycleId, reloads])

  if (state?.id !== cycleId) return <p className="text-[14px] text-neutral-500">{t('common.loading', 'Loading…')}</p>
  if (!state.data) return <p role="alert" className="text-[14px] text-error-500">{t('errors.generic', 'Something went wrong.')}</p>
  const d = state.data
  const none = t('cab.manageCycle.noRecords', 'No records')

  switch (tab) {
    case 'certificateDetails':
      return (
        <Facts
          items={[
            [t('cab.manageCycle.details.certificateNumber', 'Certificate number'), d.certificate.certificateNumber],
            [t('cab.manageCycle.details.standard', 'Standard'), d.certificate.standard],
            [t('cab.manageCycle.details.status', 'Status'), human(d.certificate.status)],
            [t('cab.manageCycle.details.issueDate', 'Issue date'), date(d.certificate.issueDate)],
            [t('cab.manageCycle.details.effectiveDate', 'Effective date'), date(d.certificate.effectiveDate)],
            [t('cab.manageCycle.details.expiryDate', 'Expiry date'), date(d.certificate.expiryDate)],
            [t('cab.manageCycle.details.decision', 'Certification decision'), d.certificate.decisionNumber],
            [t('cab.manageCycle.details.decisionDate', 'Decision date'), date(d.certificate.decisionDate)],
          ]}
        />
      )
    case 'auditHistory':
      return (
        <Table
          empty={none}
          head={[t('cab.manageCycle.audit.plan', 'Audit plan'), t('cab.manageCycle.audit.stage', 'Stage'), t('cab.manageCycle.audit.dates', 'Dates'), t('cab.manageCycle.audit.execution', 'Execution'), t('cab.manageCycle.audit.report', 'Report')]}
          rows={d.auditHistory.map((a) => [a.planNumber, human(a.stage), `${date(a.startDate)} – ${date(a.endDate)}`, human(a.executionStatus ?? a.planStatus), human(a.reportStatus)])}
        />
      )
    case 'sites':
      return (
        <Table
          empty={none}
          head={[t('cab.manageCycle.sites.name', 'Site'), t('cab.manageCycle.sites.address', 'Address'), t('cab.manageCycle.sites.employees', 'Employees (in scope)'), t('cab.manageCycle.sites.activities', 'Activities')]}
          rows={d.sites.map((s) => [s.name, s.address, `${s.employees} (${s.employeesInScope})`, s.activities])}
        />
      )
    case 'scope':
      return (
        <div className="space-y-4">
          <Facts
            items={[
              [t('cab.manageCycle.scope.certificate', 'Certificate scope'), d.scope.certificateScope],
              [t('cab.manageCycle.scope.confirmed', 'Scope confirmed in the decision'), d.scope.confirmedScope],
              [t('cab.manageCycle.scope.standards', 'Standards'), d.scope.standards.map((s) => s.name || s.code).join(', ')],
            ]}
          />
        </div>
      )
    case 'documents':
      return (
        <Table
          empty={none}
          head={[t('cab.manageCycle.documents.name', 'Document'), t('cab.manageCycle.documents.type', 'Type'), t('cab.manageCycle.documents.source', 'From'), t('cab.manageCycle.documents.uploaded', 'Uploaded')]}
          rows={d.documents.map((x) => [
            <a key={x.id} href={sameOriginUploadUrl(x.url)} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">{x.name}</a>,
            human(x.type),
            x.source === 'application' ? t('cab.manageCycle.documents.application', 'Application') : t('cab.manageCycle.documents.profile', 'Company profile'),
            date(x.uploadedAt),
          ])}
        />
      )
    case 'transfer': {
      const canLog = ['ISSUED', 'SUSPENDED'].includes(d.certificate.status)
      return (
        <div className="space-y-4">
          <Table
            empty={none}
            head={[t('cab.manageCycle.transfer.title', 'Request'), t('cab.manageCycle.transfer.direction', 'Direction'), t('cab.manageCycle.transfer.body', 'Other certification body'), t('cab.manageCycle.transfer.status', 'Status'), t('cab.manageCycle.transfer.by', 'Logged by')]}
            rows={d.transfers.map((r) => [r.title, human(r.direction), r.otherCertificationBody, human(r.status), `${r.by} · ${date(r.at)}`])}
          />
          {canLog ? (
            <ActionForm
              title={t('cab.manageCycle.transfer.logTitle', 'Log a transfer request')}
              submitLabel={t('cab.manageCycle.transfer.submit', 'Log transfer request')}
              onSubmit={() => createCertificateTransfer(cycleId, { title: form.title, direction: form.direction as 'TRANSFER_IN' | 'TRANSFER_OUT', otherCertificationBody: form.body, details: form.details }).then(done)}
            >
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.transfer.title', 'Request')}
                <input required maxLength={300} value={form.title} onChange={set('title')} className={field} />
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.transfer.direction', 'Direction')}
                <select value={form.direction} onChange={set('direction')} className={field}>
                  <option value="TRANSFER_IN">{t('cab.manageCycle.transfer.in', 'Transfer in')}</option>
                  <option value="TRANSFER_OUT">{t('cab.manageCycle.transfer.out', 'Transfer out')}</option>
                </select>
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.transfer.body', 'Other certification body')}
                <input maxLength={300} value={form.body} onChange={set('body')} className={field} />
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.transfer.details', 'Details')}
                <textarea rows={3} maxLength={5000} value={form.details} onChange={set('details')} className={field} />
              </label>
            </ActionForm>
          ) : null}
        </div>
      )
    }
    case 'suspension': {
      const status = d.certificate.status
      const action = status === 'ISSUED' ? 'suspend' : status === 'SUSPENDED' ? 'reinstate' : null
      return (
        <div className="space-y-4">
          <Facts items={[[t('cab.manageCycle.details.status', 'Status'), human(status)]]} />
          <Table
            empty={none}
            head={[t('cab.manageCycle.suspension.event', 'Event'), t('cab.manageCycle.suspension.reason', 'Reason'), t('cab.manageCycle.suspension.by', 'By'), t('cab.manageCycle.suspension.date', 'Date')]}
            rows={d.lifecycle.map((e) => [human(e.type), e.reason, e.by, date(e.at)])}
          />
          {action ? (
            <ActionForm
              title={action === 'suspend' ? t('cab.manageCycle.suspension.suspendTitle', 'Suspend this certificate') : t('cab.manageCycle.suspension.reinstateTitle', 'Reinstate this certificate')}
              submitLabel={action === 'suspend' ? t('cab.manageCycle.suspension.suspend', 'Suspend') : t('cab.manageCycle.suspension.reinstate', 'Reinstate')}
              onSubmit={() => changeCertificateSuspension(cycleId, action, form.reason).then(done)}
            >
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.suspension.reason', 'Reason')}
                <textarea required rows={3} maxLength={2000} value={form.reason} onChange={set('reason')} className={field} />
              </label>
            </ActionForm>
          ) : null}
        </div>
      )
    }
    case 'relatedApplications':
      return (
        <Table
          empty={none}
          head={[t('cab.manageCycle.related.application', 'Application'), t('cab.manageCycle.related.standards', 'Standards'), t('cab.manageCycle.related.status', 'Status'), t('cab.manageCycle.related.created', 'Created')]}
          rows={d.relatedApplications.map((r) => [r.applicationNumber, r.standards, human(r.status), date(r.createdAt)])}
        />
      )
  }
}
