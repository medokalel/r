/** Super Admin: every registered CAB with its plan, status and dates, and the decision on each receipt. */
import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { LimitFields, ModulePicker } from '@/components/subscription/PlanFields'
import { Card, Facts, SelectionSummary, StatusPill } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker'
import { ErrorState } from '@/components/ui/ErrorState'
import { FormField } from '@/components/ui/FormField'
import { SelectField } from '@/components/ui/Select'
import { TextField, Textarea } from '@/components/ui/TextField'
import { Toggle } from '@/components/ui/Toggle'
import { approveReceipt, getCab, getPricing, listCabs, listPlans, openReceipt, rejectReceipt, resendDecisionEmail, saveCustomPlan, setCabActive, type AdminPlan, type CabDetails, type CabRow, type ReceiptRecord } from '@/lib/api/subscriptionApi'
import { useDirection } from '@/context/DirectionContext'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import type { CatalogueModule } from '@/lib/subscription/access'
import { toast } from '@/lib/toast'

const STATUSES = ['PENDING_REVIEW', 'PENDING_PLAN', 'REJECTED', 'ACTIVE_ONBOARDING', 'ACTIVE', 'ENDED', 'DEACTIVATED']
const ANY_DAY: DateRange = { from: null, to: null }
/** Midnight here, `days` after this day: the list shows dates in the viewer's own time zone. */
const midnight = (day: Date | null, days = 0) => (day ? new Date(day.getFullYear(), day.getMonth(), day.getDate() + days).toISOString() : '')
type Page = Awaited<ReturnType<typeof listCabs>>

export function SuperAdminSubscriptionsPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const [filters, setFilters] = useState({ search: '', status: '', planId: '', start: ANY_DAY, registered: ANY_DAY })
  const [plans, setPlans] = useState<AdminPlan[]>([])
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<Page | null>(null)
  const [failed, setFailed] = useState(false)
  const [openCab, setOpenCab] = useState<CabDetails | null>(null)
  const [switchingOff, setSwitchingOff] = useState<CabRow | null>(null)
  const reload = () => setVersion((v) => v + 1)
  const filter = (change: Partial<typeof filters>) => {
    setFilters((old) => ({ ...old, ...change }))
    setPage(1)
  }

  useEffect(() => {
    listPlans().then((result) => setPlans(result.plans), () => {}) // the other filters still work
  }, [])
  useEffect(() => {
    let stale = false
    const timer = setTimeout(() => {
      const { start, registered, ...rest } = filters
      listCabs({
        ...rest,
        startFrom: midnight(start.from),
        startTo: midnight(start.to, 1),
        registeredFrom: midnight(registered.from),
        registeredTo: midnight(registered.to, 1),
        page: String(page),
      }).then(
        (result) => {
          if (stale) return
          setData(result)
          setFailed(false)
        },
        () => !stale && setFailed(true),
      )
    }, 250)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [filters, page, version])

  const fail = (error: unknown) => toast.error(getUserErrorMessage(error, t))
  const open = (id: string) => getCab(id).then(setOpenCab, fail)
  const setActive = (cab: CabRow, isActive: boolean) =>
    setCabActive(cab.id, isActive)
      .then(() => toast.success(t(isActive ? 'superAdmin.accountOn' : 'superAdmin.accountOff')), fail)
      .then(reload)

  return (
    <SuperAdminShell title={t('superAdmin.cabs')}>
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 [&_label]:block">
          <TextField id="cab-search" label={t('common.search')} type="search" placeholder={t('superAdmin.searchHint')} value={filters.search} onChange={(event) => filter({ search: event.target.value })} />
          <SelectField
            id="cab-status"
            label={t('superAdmin.status')}
            value={filters.status || 'ALL'}
            onChange={(value) => filter({ status: value === 'ALL' ? '' : value })}
            options={[{ value: 'ALL', label: t('superAdmin.all') }, ...STATUSES.map((s) => ({ value: s, label: t(`subscription.status.${s}`) }))]}
          />
          <SelectField
            id="cab-plan"
            label={t('superAdmin.columns.currentPlan')}
            value={filters.planId || 'ALL'}
            onChange={(value) => filter({ planId: value === 'ALL' ? '' : value })}
            options={[{ value: 'ALL', label: t('superAdmin.allPlans') }, ...plans.map((plan) => ({ value: plan.id, label: plan.name })), { value: 'CUSTOM', label: t('subscription.customPlan') }]}
          />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('superAdmin.startDate')}><DateRangePicker value={filters.start} onChange={(start) => filter({ start })} /></FormField>
          <FormField label={t('superAdmin.registeredOn')}><DateRangePicker value={filters.registered} onChange={(registered) => filter({ registered })} /></FormField>
        </div>
      </Card>
      {failed ? (
        <ErrorState onRetry={reload} />
      ) : (
        <section className="rounded-[16px] border border-[#ececec] bg-white py-5">
          <p className="mb-4 px-5 text-[13px] text-neutral-500">{data ? t('superAdmin.total', { total: data.pagination.total }) : t('common.loading')}</p>
          <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-center text-[14px] text-neutral-700">
            <thead>
              <tr className="bg-[#1236a3] text-white">
                {['cab', 'status', 'currentPlan', 'request', 'start', 'end', 'registered', 'account'].map((key) => (
                  <th key={key} scope="col" className="px-4 py-4 text-[14px] font-medium">{t(`superAdmin.columns.${key}`)}</th>
                ))}
                <th scope="col"><span className="sr-only">{t('superAdmin.open')}</span></th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((cab, index) => {
                const shown = cab.current ?? cab.ended
                return (
                  <tr key={cab.id} className={index % 2 ? 'bg-[#f9fafc]' : undefined}>
                    <td className="max-w-[240px] px-4 py-4">
                      <span className="block truncate text-body-3-medium text-neutral-900">{cab.name || cab.email || '—'}</span>
                      <span className="block truncate text-[12px] text-neutral-500">{cab.email}</span>
                    </td>
                    <td className="px-4 py-4"><StatusPill status={cab.isActive ? cab.status : 'DEACTIVATED'} /></td>
                    <td className="px-4 py-4">{shown ? format.planName(shown) : '—'}</td>
                    <td className="px-4 py-4">
                      {cab.request ? (
                        <span className="flex flex-col items-center gap-1">{format.planName(cab.request)}<StatusPill status={cab.request.state} /></span>
                      ) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">{format.date(shown?.startDate)}</td>
                    <td className="whitespace-nowrap px-4 py-4">{shown && !shown.endDate ? t('subscription.noEnd') : format.date(shown?.endDate)}</td>
                    <td className="whitespace-nowrap px-4 py-4">{format.date(cab.registeredAt)}</td>
                    <td className="px-4 py-4">
                      <Toggle checkedRight checked={cab.isActive} label={t(cab.isActive ? 'users.status.active' : 'users.status.inactive')} onChange={(on) => (on ? void setActive(cab, true) : setSwitchingOff(cab))} />
                    </td>
                    <td className="px-4 py-4">
                      <Button size="sm" variant={cab.request?.state === 'PENDING' ? 'primary' : 'secondary'} onClick={() => void open(cab.id)}>
                        {t(cab.request?.state === 'PENDING' ? 'superAdmin.review' : 'superAdmin.open')}
                      </Button>
                    </td>
                  </tr>
                )
              })}
              {(!data || !data.items.length) && (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-500">{data ? t('superAdmin.empty') : t('common.loading')}</td></tr>
              )}
            </tbody>
          </table>
          </div>
          {data && data.pagination.totalPages > 1 && <TablePagination page={page} totalPages={data.pagination.totalPages} onPageChange={setPage} className="mt-5 px-5" />}
        </section>
      )}
      {openCab && <CabDialog cab={openCab} onChange={(cab) => { setOpenCab(cab); reload() }} onClose={() => setOpenCab(null)} />}
      <ConfirmDialog
        open={switchingOff !== null}
        title={t('superAdmin.switchOffTitle', { cab: switchingOff?.name || switchingOff?.email })}
        description={t('superAdmin.switchOffBody')}
        confirmLabel={t('superAdmin.deactivate')}
        destructive
        onConfirm={() => setActive(switchingOff!, false).then(() => setSwitchingOff(null))}
        onClose={() => setSwitchingOff(null)}
      />
    </SuperAdminShell>
  )
}

function CabDialog({ cab, onChange, onClose }: { cab: CabDetails; onChange: (cab: CabDetails) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const format = useSubscriptionFormat()
  const [deciding, setDeciding] = useState<'approve' | 'reject' | null>(null)
  const [reason, setReason] = useState('')
  const [catalogue, setCatalogue] = useState<CatalogueModule[] | null>(null) // open = editing the custom plan
  const { request, current, ended } = cab
  const shown = current ?? ended
  const waiting = request?.state === 'PENDING' ? cab.payments.find((p) => p.id === request.paymentId) : undefined
  const fail = (error: unknown) => toast.error(getUserErrorMessage(error, t))
  const loadCatalogue = () => getPricing().then((pricing) => setCatalogue(pricing.catalogue))

  const decide = async () => {
    if (!waiting) return
    try {
      onChange(deciding === 'approve' ? await approveReceipt(waiting.id) : await rejectReceipt(waiting.id, reason.trim()))
      toast.success(t(deciding === 'approve' ? 'superAdmin.approved' : 'superAdmin.rejected'))
    } catch (error) {
      fail(error)
      await getCab(cab.id).then(onChange, () => {})
    }
    setDeciding(null)
    setReason('')
  }
  const resend = (payment: ReceiptRecord) =>
    resendDecisionEmail(payment.id)
      .then(() => toast.success(t('superAdmin.emailSent')), fail)
      .then(() => getCab(cab.id))
      .then(onChange, () => {})

  return (
    <Dialog.Root open onOpenChange={(next) => !next && !deciding && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content dir={dir} aria-describedby={undefined} className="fixed start-1/2 top-1/2 z-40 flex max-h-[90vh] w-[min(860px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-[var(--radius-md)] bg-white p-6 focus:outline-none rtl:translate-x-1/2">
          <div className="flex flex-wrap items-center gap-3">
            <Dialog.Title className="text-[20px] font-semibold text-neutral-900">{cab.name || cab.email}</Dialog.Title>
            <StatusPill status={cab.isActive ? cab.status : 'DEACTIVATED'} />
            <Button className="ms-auto" size="sm" variant="secondary" onClick={onClose}>{t('common.close')}</Button>
          </div>
          <Facts
            items={[
              [t('superAdmin.contact'), [cab.contactName, cab.email].filter(Boolean).join(' · ') || '—'],
              [t('superAdmin.columns.registered'), format.date(cab.registeredAt)],
              [t('subscription.teamMembers'), current ? `${cab.usage.teamMembers} / ${format.limit(cab.limits.teamMembers)}` : cab.usage.teamMembers],
              ...(current ? format.limits(current).slice(1).map(({ label, value }) => [label, value] as [string, string]) : []),
              [t('superAdmin.columns.currentPlan'), shown ? format.planName(shown) : '—'],
              [t('superAdmin.columns.start'), format.date(shown?.startDate)],
              [t('superAdmin.columns.end'), current && !current.endDate ? t('subscription.noEnd') : format.date(shown?.endDate)],
              ...(request
                ? ([
                    [t('subscription.requestedPlan'), format.planName(request)],
                    [t('subscription.price'), format.price(request)],
                    [t('subscription.startsOn'), request.effectiveDate ? format.date(request.effectiveDate) : t('subscription.onApproval')],
                  ] as [string, string][])
                : []),
            ]}
          />
          {current && !current.planId && !catalogue && (
            <Button className="self-start" size="sm" variant="secondary" onClick={() => void loadCatalogue().catch(fail)}>{t('superAdmin.editCustom')}</Button>
          )}
          {current && !current.planId && catalogue && <CustomPlanForm cab={cab} catalogue={catalogue} onAdded={loadCatalogue} onSaved={onChange} onClose={() => setCatalogue(null)} />}
          {waiting && (
            <div className="flex flex-col gap-5 rounded-[var(--radius-sm)] border border-warning-200 p-4">
              {waiting.selection && (
                <>
                  <h2 className="text-body-2-semibold text-neutral-900">{t('superAdmin.expected', { total: format.money(waiting.amount, waiting.currency) })}</h2>
                  <SelectionSummary selection={waiting.selection} />
                </>
              )}
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => void openReceipt(waiting.id, 'admin').catch(fail)}>{t('subscription.viewReceipt')}</Button>
                <Button onClick={() => setDeciding('approve')}>{t('superAdmin.approve')}</Button>
                <Button variant="destructive" onClick={() => setDeciding('reject')}>{t('superAdmin.reject')}</Button>
              </div>
            </div>
          )}
          <div>
            <h2 className="mb-3 text-body-2-semibold text-neutral-900">{t('superAdmin.history')}</h2>
            {!cab.payments.length && <p className="text-body-3 text-neutral-500">{t('superAdmin.noReceipts')}</p>}
            <ul className="flex flex-col gap-3">
              {cab.payments.map((payment) => (
                <li key={payment.id} className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-neutral-100 p-4 text-body-3 text-neutral-700">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-body-3-medium text-neutral-900">{format.planName(payment)}</span>
                    <span>{format.price({ price: payment.amount, currency: payment.currency, billingPeriod: payment.billingPeriod })}</span>
                    <StatusPill status={payment.status} />
                    <button type="button" className="ms-auto text-primary hover:underline" onClick={() => void openReceipt(payment.id, 'admin').catch(fail)}>{t('subscription.viewReceipt')}</button>
                  </div>
                  <p>
                    {t('subscription.sentOn')}: {format.date(payment.submittedAt)}
                    {payment.paymentReference && ` · ${t('subscription.paymentReference')}: ${payment.paymentReference}`}
                    {payment.startDate && ` · ${format.date(payment.startDate)} – ${format.date(payment.endDate)}`}
                  </p>
                  {payment.reviewedAt && <p>{t('superAdmin.decidedBy', { name: payment.reviewedBy ?? '—', date: format.date(payment.reviewedAt) })}</p>}
                  {payment.rejectionReason && <p>{t('superAdmin.reason')}: {payment.rejectionReason}</p>}
                  {payment.emailError ? (
                    <Alert tone="error" title={t('superAdmin.emailFailed')} actions={<Button size="sm" variant="secondary" onClick={() => void resend(payment)}>{t('superAdmin.resend')}</Button>} />
                  ) : (
                    payment.emailSentAt && (
                      <p>
                        {t('superAdmin.emailSentOn', { date: format.date(payment.emailSentAt) })}{' '}
                        <button type="button" className="text-primary hover:underline" onClick={() => void resend(payment)}>{t('superAdmin.resend')}</button>
                      </p>
                    )
                  )}
                </li>
              ))}
            </ul>
          </div>
          <ConfirmDialog
            open={deciding !== null}
            title={t(deciding === 'reject' ? 'superAdmin.rejectTitle' : 'superAdmin.approveTitle')}
            description={
              deciding === 'reject'
                ? t('superAdmin.rejectBody')
                : request?.effectiveDate
                  ? t('superAdmin.approveLater', { plan: format.planName(request), date: format.date(request.effectiveDate) })
                  : t('superAdmin.approveNow', { plan: request && format.planName(request) })
            }
            confirmLabel={t(deciding === 'reject' ? 'superAdmin.reject' : 'superAdmin.approve')}
            destructive={deciding === 'reject'}
            confirmDisabled={deciding === 'reject' && !reason.trim()}
            onConfirm={decide}
            onClose={() => setDeciding(null)}
          >
            {deciding === 'reject' && <Textarea aria-label={t('superAdmin.reason')} placeholder={t('superAdmin.reason')} rows={3} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} />}
          </ConfirmDialog>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Changes the modules and limits of one CAB's custom plan, at once and for that CAB only. */
function CustomPlanForm({ cab, catalogue, onAdded, onSaved, onClose }: { cab: CabDetails; catalogue: CatalogueModule[]; onAdded: () => Promise<void>; onSaved: (cab: CabDetails) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { teamMembers: teamLimit, certificates: certificateLimit, iafApiCalls, supportHours } = cab.limits
  const [form, setForm] = useState({ modules: cab.modules, teamLimit, certificateLimit, iafApiCalls, supportHours })
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      onSaved(await saveCustomPlan(cab.id, form))
      toast.success(t('superAdmin.planSaved'))
      onClose()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      setBusy(false)
    }
  }
  return (
    <section aria-label={t('superAdmin.editCustom')} className="flex flex-col gap-4 rounded-[var(--radius-sm)] border border-neutral-100 p-4">
      <p className="text-body-3 text-neutral-600">{t('superAdmin.editCustomHint')}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <LimitFields id="custom" value={form} onChange={(change) => setForm({ ...form, ...change })} />
      </div>
      <ModulePicker
        catalogue={catalogue}
        value={form.modules}
        onChange={(modules) => setForm({ ...form, modules })}
        onAdded={async (code) => {
          await onAdded()
          setForm((prev) => ({ ...prev, modules: [...prev.modules, code] }))
        }}
      />
      <div className="flex gap-3">
        <Button size="sm" disabled={busy || !form.modules.length} onClick={() => void save()}>{busy ? t('common.saving') : t('common.save')}</Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </section>
  )
}
