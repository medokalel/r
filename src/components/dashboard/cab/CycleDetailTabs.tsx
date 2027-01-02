import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import i18n from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  changeCertificateSuspension,
  createCertificateScopeChange,
  createCertificateSiteChange,
  createCertificateTransfer,
  extendCertificateValidity,
  getCertificationCycleExtras,
  reissueCertificate,
  withdrawCertificate,
  type CertificationCycleExtras,
} from '@/lib/api/cabCertificationApi'
import { DatePicker } from '@/components/ui/DatePicker'
import { sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import { useMay } from '@/lib/subscription/store'

export type CycleDetailTab = 'certificateDetails' | 'auditHistory' | 'sites' | 'scope' | 'documents' | 'relatedApplications' | 'transfer' | 'suspension' | 'findings' | 'history'

const card = 'rounded-[16px] border border-neutral-200 bg-white'
const th = 'px-5 py-3.5 text-start'
const td = 'px-5 py-4'
/** A backend code (ISSUED, STAGE_1…) as text: translated when `cab.manageCycle.values.<CODE>` exists, else prettified English. */
const human = (code: string | null) =>
  code ? i18n.t(`cab.manageCycle.values.${code}`, { defaultValue: code.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) }) : '—'
const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(i18n.language?.startsWith('ar') ? 'ar-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const siteChangeLabel = (type: string) => i18n.t(`cab.manageCycle.sites.types.${type}`, { defaultValue: human(type) })

const TONES = {
  green: 'bg-[#eafaf1] text-[#16a34a]',
  red: 'bg-[#fef2f2] text-[#dc2626]',
  amber: 'bg-[#fff6e5] text-[#d97706]',
  blue: 'bg-[#e8edfc] text-[#1236a3]',
  grey: 'bg-neutral-100 text-neutral-600',
}
/** A status word as a coloured pill, same tones as the other app tables. */
const toneOf = (text: string) =>
  /complet|issued|active|closed|accepted|approved|reinstat|verified|transfer ?in/i.test(text) ? TONES.green
  : /withdr|suspend|reject|refus|overdue|major|expired|transfer ?out/i.test(text) ? TONES.red
  : /progress|pending|submitted|draft|review|minor|open|planned|special|stage/i.test(text) ? TONES.amber
  : TONES.grey
const pill = (text: string | null) => (!text || text === '—' ? '—' : <span className={`inline-flex items-center rounded-[4px] px-3 py-1 text-[12px] font-medium leading-tight ${toneOf(text)}`}>{text}</span>)
const idText = (text: string | null) => <span className="font-bold text-[#1236a3]">{text}</span>

function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="rounded-[16px] border border-[#ececec] bg-white px-6 py-10 text-center text-[13px] text-neutral-500 shadow-sm">{empty}</p>
  return (
    <div className="overflow-hidden rounded-[16px] border border-[#ececec] bg-white shadow-sm">
      <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-start">
        <thead>
          <tr className="border-b bg-[#1236a3] text-[13px] font-semibold text-white">{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#f2f4f8] text-[13px] text-neutral-800">
          {rows.map((row, i) => (
            <tr key={i} className="transition-colors hover:bg-[#fafcff]">{row.map((cell, j) => <td key={j} className={td}>{cell ?? '—'}</td>)}</tr>
          ))}
        </tbody>
      </table>
      </div>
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

const EMPTY_FORM = { reason: '', title: '', direction: 'TRANSFER_IN', body: '', details: '', proposed: '', siteChange: 'ADD_SITE', siteName: '', siteAddress: '' }

/** The tabs of the manage-cycle page. One request per cycle, shared by all tabs. */
export function CycleDetailTabs({ cycleId, tab, onTab }: { cycleId: string; tab: CycleDetailTab; onTab?: (tab: CycleDetailTab) => void }) {
  const may = useMay()
  const [act, setAct] = useState<"" | "reissue" | "extend" | "withdraw">("")
  const { t } = useTranslation()
  const [state, setState] = useState<{ id: string; data: CertificationCycleExtras | null; failed: boolean } | null>(null)
  const [reloads, setReloads] = useState(0)
  const [form, setForm] = useState(EMPTY_FORM)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const done = () => {
    setForm(EMPTY_FORM)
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
  const open = !d.manual && ['ISSUED', 'SUSPENDED'].includes(d.certificate.status)
  /** Says why the forms are missing instead of leaving the tab empty. */
  const whoMay = open && !may('CERTIFICATES') ? (
    <p role="note" className="rounded-[12px] bg-[#f3f6fd] px-5 py-4 text-[14px] text-neutral-700">
      {t('cab.manageCycle.onlyCertificationManager', 'You can view this page. Only the Certification Manager can request or make changes here.')}
    </p>
  ) : null

  switch (tab) {
    case 'certificateDetails': {
      const live = !d.manual && d.certificate.status === 'ISSUED'
      const firstFrom = d.certificate.initialCertificationDate ?? d.versions?.[0]?.from ?? d.certificate.effectiveDate
      const btn = 'rounded-[8px] bg-primary px-4 py-2 text-[14px] font-semibold text-white'
      const btnOutline = 'rounded-[8px] border border-primary px-4 py-2 text-[14px] font-semibold text-primary'
      const reload = () => window.location.assign('/cab/certification')
      return (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[3fr_2fr]">
          <div className={`${card} p-6`}>
            <h3 className="text-[18px] font-bold text-neutral-900">{t('cab.manageCycle.details.title', 'Certificate details')}</h3>
            <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
              {([
                [t('cab.manageCycle.details.certificateNumber', 'Certificate number'), d.certificate.certificateNumber],
                [t('cab.manageCycle.details.standard', 'Standard'), d.certificate.standard],
                [t('cab.manageCycle.details.status', 'Status'), human(d.certificate.status)],
                [t('cab.manageCycle.details.version', 'Version'), String(d.certificate.revisionNumber ?? 1)],
                [t('cab.manageCycle.details.validFrom', 'Valid from'), date(d.certificate.effectiveDate)],
                [t('cab.manageCycle.details.validUntil', 'Valid until'), date(d.certificate.expiryDate)],
                [t('cab.manageCycle.details.initial', 'Initial certification'), date(firstFrom)],
                [t('cab.manageCycle.details.origin', 'Cycle origin'), d.manual ? t('cab.manageCycle.details.migrated', 'Migrated') : t('cab.manageCycle.details.onIssue', 'Opened on issue')],
              ] as [string, string][]).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[12px] font-medium text-neutral-500">{label}</dt>
                  <dd className="mt-0.5 text-[15px] font-semibold text-neutral-900">{value || '—'}</dd>
                </div>
              ))}
            </dl>
            {whoMay && <div className="mt-6">{whoMay}</div>}
            {!d.manual && may('CERTIFICATES') && (
              <div className="mt-6 flex flex-wrap gap-3">
                {live && <button type="button" className={btn} onClick={() => setAct('reissue')}>{t('cab.manageCycle.details.reissue', 'Reissue certificate')}</button>}
                {live && <button type="button" className={btn} onClick={() => setAct('extend')}>{t('cab.manageCycle.details.extend', 'Extend validity')}</button>}
                {['ISSUED', 'SUSPENDED'].includes(d.certificate.status) && (
                  <button type="button" className={btnOutline} onClick={() => onTab?.('suspension')}>
                    {d.certificate.status === 'SUSPENDED' ? t('cab.manageCycle.suspension.reinstate', 'Reinstate') : t('cab.manageCycle.details.suspend', 'Suspend certificate')}
                  </button>
                )}
                {['ISSUED', 'SUSPENDED'].includes(d.certificate.status) && <button type="button" className={btnOutline} onClick={() => setAct('withdraw')}>{t('cab.manageCycle.details.withdraw', 'Withdraw certificate')}</button>}
              </div>
            )}
            {act === 'reissue' && (
              <div className="mt-4"><ActionForm title={t('cab.manageCycle.details.reissue', 'Reissue certificate')} submitLabel={t('cab.manageCycle.details.reissue', 'Reissue certificate')} onSubmit={() => reissueCertificate(cycleId, form.reason).then(reload)}>
                <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.suspension.reason', 'Reason')}<textarea required rows={3} maxLength={2000} value={form.reason} onChange={set('reason')} className={field} /></label>
              </ActionForm></div>
            )}
            {act === 'extend' && (
              <div className="mt-4"><ActionForm title={t('cab.manageCycle.details.extend', 'Extend validity')} submitLabel={t('cab.manageCycle.details.extend', 'Extend validity')} onSubmit={() => extendCertificateValidity(cycleId, form.proposed, form.reason).then(reload)}>
                <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.details.newExpiry', 'New expiry date (up to 6 months)')}<DatePicker value={form.proposed ? new Date(`${form.proposed}T00:00:00`) : null} onChange={(d) => setForm((f) => ({ ...f, proposed: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }))} /></label>
                <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.suspension.reason', 'Reason')}<textarea required rows={3} maxLength={2000} value={form.reason} onChange={set('reason')} className={field} /></label>
              </ActionForm></div>
            )}
            {act === 'withdraw' && (
              <div className="mt-4"><ActionForm title={t('cab.manageCycle.details.withdraw', 'Withdraw certificate')} submitLabel={t('cab.manageCycle.details.withdraw', 'Withdraw certificate')} onSubmit={() => withdrawCertificate(cycleId, form.reason).then(reload)}>
                <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.suspension.reason', 'Reason')}<textarea required rows={3} maxLength={2000} value={form.reason} onChange={set('reason')} className={field} /></label>
              </ActionForm></div>
            )}
          </div>
          <div className={`${card} p-6`}>
            <h3 className="text-[18px] font-bold text-neutral-900">{t('cab.manageCycle.details.versions', 'Versions')}</h3>
            <ul className="mt-3 space-y-2">
              {(d.versions ?? []).map((v) => (
                <li key={v.id} className="rounded-[8px] bg-neutral-50 px-3 py-2 text-[14px]">
                  <span className="font-semibold text-neutral-900">{d.certificate.certificateNumber}</span> · v{v.revision} · {human(v.status)}
                  <span className="block text-[12px] text-neutral-500">{date(v.from)} – {date(v.to)}</span>
                </li>
              ))}
            </ul>
            <h3 className="mt-6 text-[18px] font-bold text-neutral-900">{t('cab.manageCycle.details.statusHistory', 'Status history')}</h3>
            {d.lifecycle.length === 0 ? (
              <p className="mt-3 rounded-[8px] bg-neutral-50 px-3 py-6 text-center text-[14px] text-neutral-500">{t('cab.manageCycle.details.noStatusChanges', 'No status changes recorded yet.')}</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {d.lifecycle.map((e) => (
                  <li key={e.id} className="rounded-[8px] bg-neutral-50 px-3 py-2 text-[14px]">
                    <span className="font-semibold text-neutral-900">{human(e.type)}</span> · {date(e.at)}
                    <span className="block text-[12px] text-neutral-500">{e.reason} — {e.by}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )
    }
    case 'auditHistory':
      return (
        <Table
          empty={none}
          head={[t('cab.manageCycle.audit.plan', 'Audit plan'), t('cab.manageCycle.audit.stage', 'Stage'), t('cab.manageCycle.audit.dates', 'Dates'), t('cab.manageCycle.audit.execution', 'Execution'), t('cab.manageCycle.audit.report', 'Report')]}
          rows={d.auditHistory.map((a) => [idText(a.planNumber), human(a.stage), `${date(a.startDate)} – ${date(a.endDate)}`, pill(human(a.executionStatus ?? a.planStatus)), pill(human(a.reportStatus))])}
        />
      )
    case 'findings':
      return (
        <Table
          empty={none}
          head={[t('cab.manageCycle.findings.number', 'Finding'), t('cab.manageCycle.audit.plan', 'Audit plan'), t('cab.manageCycle.findings.classification', 'Classification'), t('cab.manageCycle.findings.requirement', 'Requirement'), t('cab.manageCycle.findings.statement', 'Statement'), t('cab.manageCycle.details.status', 'Status'), t('cab.manageCycle.findings.due', 'Due')]}
          rows={d.findings.map((f) => [idText(f.number), idText(f.planNumber), pill(human(f.classification)), f.requirement, f.statement, pill(human(f.status)), date(f.dueDate)])}
        />
      )
    case 'history': {
      const events: { at: string; what: string; detail: string | null; by: string | null }[] = [
        ...d.lifecycle.map((e) => ({ at: e.at, what: human(e.type), detail: e.reason, by: e.by })),
        ...d.transfers.map((r) => ({ at: r.at, what: human(r.direction), detail: r.title, by: r.by })),
        ...d.auditHistory.map((a) => ({ at: a.completedAt ?? a.startDate, what: `${human(a.stage)} · ${human(a.executionStatus ?? a.planStatus)}`, detail: a.planNumber, by: a.leadAuditor ?? null })),
      ].sort((a, b) => b.at.localeCompare(a.at))
      return (
        <Table
          empty={none}
          head={[t('cab.manageCycle.suspension.date', 'Date'), t('cab.manageCycle.suspension.event', 'Event'), t('cab.manageCycle.history.detail', 'Details'), t('cab.manageCycle.suspension.by', 'By')]}
          rows={events.map((e) => [date(e.at), pill(e.what), e.detail, e.by])}
        />
      )
    }
    case 'sites':
      return (
        <div className="space-y-4">
          <Table
            empty={none}
            head={[t('cab.manageCycle.sites.name', 'Site'), t('cab.manageCycle.sites.address', 'Address'), t('cab.manageCycle.sites.employees', 'Employees (in scope)'), t('cab.manageCycle.sites.activities', 'Activities')]}
            rows={d.sites.map((s) => [s.name, s.address, `${s.employees} (${s.employeesInScope})`, s.activities])}
          />
          <Table
            empty={t('cab.manageCycle.sites.noRequests', 'No site change requests')}
            head={[t('cab.manageCycle.sites.requestTitle', 'Site change request'), t('cab.manageCycle.sites.changeType', 'Type of change'), t('cab.manageCycle.sites.name', 'Site'), t('cab.manageCycle.transfer.status', 'Status'), t('cab.manageCycle.transfer.by', 'Logged by')]}
            rows={d.siteChanges.map((r) => [r.title, siteChangeLabel(r.changeType), r.siteName, human(r.status), `${r.by} · ${date(r.at)}`])}
          />
          {whoMay}
          {open && may('CERTIFICATES_CHANGES') ? (
            <ActionForm
              title={t('cab.manageCycle.sites.logTitle', 'Request a site change')}
              submitLabel={t('cab.manageCycle.scope.submit', 'Submit request')}
              onSubmit={() => createCertificateSiteChange(cycleId, { title: form.title, changeType: form.siteChange as 'ADD_SITE' | 'REMOVE_SITE' | 'CHANGE_SITE', siteName: form.siteName, siteAddress: form.siteAddress, details: form.details }).then(done)}
            >
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.sites.requestTitle', 'Site change request')}
                <input required maxLength={300} value={form.title} onChange={set('title')} className={field} />
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.sites.changeType', 'Type of change')}
                <select value={form.siteChange} onChange={set('siteChange')} className={field}>
                  {['ADD_SITE', 'REMOVE_SITE', 'CHANGE_SITE'].map((type) => <option key={type} value={type}>{siteChangeLabel(type)}</option>)}
                </select>
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.sites.name', 'Site')}
                <input required maxLength={300} value={form.siteName} onChange={set('siteName')} className={field} />
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.sites.address', 'Address')}
                <input maxLength={500} value={form.siteAddress} onChange={set('siteAddress')} className={field} />
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.transfer.details', 'Details')}
                <textarea rows={3} maxLength={5000} value={form.details} onChange={set('details')} className={field} />
              </label>
            </ActionForm>
          ) : null}
        </div>
      )
    case 'scope': {
      const canRequest = open && may('CERTIFICATES_CHANGES')
      return (
        <div className="space-y-4">
          <Facts
            items={[
              [t('cab.manageCycle.scope.certificate', 'Certificate scope'), d.scope.certificateScope],
              [t('cab.manageCycle.scope.standards', 'Standards'), d.scope.standards.map((s) => s.name || s.code).join(', ')],
            ]}
          />
          <Table
            empty={none}
            head={[t('cab.manageCycle.scope.requestTitle', 'Scope change request'), t('cab.manageCycle.scope.proposed', 'Proposed scope'), t('cab.manageCycle.transfer.status', 'Status'), t('cab.manageCycle.transfer.by', 'Logged by')]}
            rows={d.scopeChanges.map((r) => [r.title, r.proposedScope, human(r.status), `${r.by} · ${date(r.at)}`])}
          />
          {whoMay}
          {canRequest ? (
            <ActionForm
              title={t('cab.manageCycle.scope.logTitle', 'Request a scope change')}
              submitLabel={t('cab.manageCycle.scope.submit', 'Submit request')}
              onSubmit={() => createCertificateScopeChange(cycleId, { title: form.title, proposedScope: form.proposed, details: form.details }).then(done)}
            >
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.scope.requestTitle', 'Scope change request')}
                <input required maxLength={300} value={form.title} onChange={set('title')} className={field} />
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.scope.proposed', 'Proposed scope')}
                <textarea rows={3} maxLength={5000} value={form.proposed} onChange={set('proposed')} className={field} />
              </label>
              <label className="block text-[13px] font-medium text-neutral-700">{t('cab.manageCycle.transfer.details', 'Details')}
                <textarea rows={3} maxLength={5000} value={form.details} onChange={set('details')} className={field} />
              </label>
            </ActionForm>
          ) : null}
        </div>
      )
    }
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
      const canLog = open && may('CERTIFICATES_TRANSFERS')
      return (
        <div className="space-y-4">
          <Table
            empty={none}
            head={[t('cab.manageCycle.transfer.title', 'Request'), t('cab.manageCycle.transfer.direction', 'Direction'), t('cab.manageCycle.transfer.body', 'Other certification body'), t('cab.manageCycle.transfer.status', 'Status'), t('cab.manageCycle.transfer.by', 'Logged by')]}
            rows={d.transfers.map((r) => [r.title, human(r.direction), r.otherCertificationBody, human(r.status), `${r.by} · ${date(r.at)}`])}
          />
          {whoMay}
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
      const action = d.manual || !may('CERTIFICATES') ? null : status === 'ISSUED' ? 'suspend' : status === 'SUSPENDED' ? 'reinstate' : null
      return (
        <div className="space-y-4">
          <Facts items={[[t('cab.manageCycle.details.status', 'Status'), human(status)]]} />
          <Table
            empty={none}
            head={[t('cab.manageCycle.suspension.event', 'Event'), t('cab.manageCycle.suspension.reason', 'Reason'), t('cab.manageCycle.suspension.by', 'By'), t('cab.manageCycle.suspension.date', 'Date')]}
            rows={d.lifecycle.map((e) => [human(e.type), e.reason, e.by, date(e.at)])}
          />
          {whoMay}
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
