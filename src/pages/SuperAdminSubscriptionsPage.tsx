/** Super Admin: every registered CAB with its plan, status and dates, and the decision on each receipt. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { AppIcon, CalendarIcon, MailIcon, UserIcon } from '@/components/icons'
import { SentPayment } from '@/components/dashboard/PaymentReceipt'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { LimitFields, ModulePicker } from '@/components/subscription/PlanFields'
import { Card, SelectionSummary, StatusPill } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker'
import { ErrorState } from '@/components/ui/ErrorState'
import { FormField } from '@/components/ui/FormField'
import { SelectField } from '@/components/ui/Select'
import { TextField, Textarea } from '@/components/ui/TextField'
import { Toggle } from '@/components/ui/Toggle'
import { approveReceipt, getCab, getPricing, listCabs, listPlans, receiptLink, rejectReceipt, resendDecisionEmail, saveCustomPlan, setCabActive, type AdminPlan, type CabDetails, type CabRow, type ReceiptRecord } from '@/lib/api/subscriptionApi'
import { useDirection } from '@/context/DirectionContext'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { SUPER_ADMIN_PLANS, type CatalogueModule } from '@/lib/subscription/access'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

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
      .then((saved) => {
        setOpenCab((shown) => shown && saved)
        toast.success(t(isActive ? 'superAdmin.accountOn' : 'superAdmin.accountOff'))
      }, fail)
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
            label={t('subscription.plan')}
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
      {openCab && <CabDialog cab={openCab} onChange={(cab) => { setOpenCab(cab); reload() }} onActive={(on) => (on ? void setActive(openCab, true) : setSwitchingOff(openCab))} onClose={() => setOpenCab(null)} />}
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

const heading = 'text-[13px] font-semibold uppercase text-neutral-600 ltr:tracking-[0.6px]'

function CabDialog({ cab, onChange, onActive, onClose }: { cab: CabDetails; onChange: (cab: CabDetails) => void; onActive: (isActive: boolean) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const format = useSubscriptionFormat()
  const navigate = useNavigate()
  const [deciding, setDeciding] = useState<'approve' | 'reject' | null>(null)
  const [reason, setReason] = useState('')
  const [catalogue, setCatalogue] = useState<CatalogueModule[] | null>(null) // open = editing the custom plan
  const { request, current, ended } = cab
  const shown = current ?? ended
  const paid = shown && cab.payments.find((p) => p.status === 'APPROVED' && p.startDate === shown.startDate)
  const waiting = request?.state === 'PENDING' ? cab.payments.find((p) => p.id === request.paymentId) : undefined
  const decided = cab.payments.filter((p) => p !== waiting)
  const fail = (error: unknown) => toast.error(getUserErrorMessage(error, t))
  const loadCatalogue = () => getPricing().then((pricing) => setCatalogue(pricing.catalogue))
  const editCustom = () => void loadCatalogue().catch(fail)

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
        <Dialog.Content
          dir={dir}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault() // the pop-up itself, not the first link in it
            ;(event.currentTarget as HTMLElement).focus()
          }}
          className="fixed start-1/2 top-1/2 z-40 flex max-h-[92vh] w-[min(960px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[16px] bg-white shadow-[0_24px_60px_rgba(11,31,92,0.25)] focus:outline-none rtl:translate-x-1/2"
        >
          <header className="flex items-start gap-4 border-b border-[#ececec] px-5 pb-5 pt-6 sm:px-8">
            <span aria-hidden className="grid size-[52px] shrink-0 place-items-center rounded-[12px] bg-primary-subtle text-[20px] font-bold text-primary max-sm:hidden">{(cab.name || cab.email).charAt(0).toUpperCase()}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Dialog.Title className="min-w-0 break-words text-[24px] font-bold leading-tight text-[#0b1f5c]"><bdi>{cab.name || cab.email}</bdi></Dialog.Title>
                <StatusPill status={cab.isActive ? cab.status : 'DEACTIVATED'} className="rounded-full py-1" />
                {shown && <span className="rounded-full bg-primary-subtle px-2.5 py-1 text-[12px] font-semibold text-primary">{t('subscription.plan')}: <bdi>{format.planName(shown)}</bdi></span>}
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-neutral-600">
                {cab.contactName && <li className="inline-flex items-center gap-1.5"><AppIcon icon={UserIcon} size={16} />{t('superAdmin.admin')} <b className="font-semibold text-neutral-900"><bdi>{cab.contactName}</bdi></b></li>}
                {cab.email && <li className="inline-flex min-w-0 items-center gap-1.5"><AppIcon icon={MailIcon} size={16} className="shrink-0" /><a href={`mailto:${cab.email}`} className="min-w-0 break-all font-medium text-primary hover:underline"><bdi>{cab.email}</bdi></a></li>}
                <li className="inline-flex items-center gap-1.5"><CalendarIcon className="size-4" />{t('superAdmin.columns.registered')} <b className="font-semibold text-neutral-900">{format.date(cab.registeredAt)}</b></li>
              </ul>
            </div>
            <Button size="icon" variant="outline" aria-label={t('common.close')} onClick={onClose}><svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></Button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-6 sm:px-8">
            {waiting && (
              <section className="flex flex-col gap-3">
                <h2 className={heading}>{t('superAdmin.waitingForYou')}</h2>
                <PaymentCard payment={waiting} email={cab.email} startsOn={request?.effectiveDate ? format.date(request.effectiveDate) : t('subscription.onApproval')} />
              </section>
            )}

            <section className="flex flex-col gap-3">
              <h2 className={heading}>{t(current || !ended ? 'superAdmin.currentSubscription' : 'superAdmin.lastSubscription')}</h2>
              {shown ? (
                <div className="grid grid-cols-1 items-center gap-6 rounded-[12px] border border-[#ececec] px-5 py-5 sm:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="break-words text-[20px] font-bold text-[#0b1f5c]"><bdi>{format.planName(shown)}</bdi></p>
                    <p className="text-[15px] font-semibold text-neutral-900">{format.price(shown)}</p>
                    {paid && paid.reviewedAt && <p className="text-[12px] text-neutral-600">{t('superAdmin.approvedBy', { name: paid.reviewedBy ?? '—', date: format.date(paid.reviewedAt) })}</p>}
                  </div>
                  <div className="flex flex-col gap-2">
                    <p className="flex flex-wrap justify-between gap-x-4 text-[13px] text-neutral-600">
                      <span>{t('superAdmin.columns.start')} <b className="font-semibold text-neutral-900">{format.date(shown.startDate)}</b></span>
                      <span>{shown.endDate ? <>{t('superAdmin.columns.end')} <b className="font-semibold text-neutral-900">{format.date(shown.endDate)}</b></> : t('subscription.noEnd')}</span>
                    </p>
                    {shown.startDate && shown.endDate && (
                      <>
                        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-[#eceff5]">
                          <div className={cn('h-2 rounded-full', current ? 'bg-primary' : 'bg-error-600')} style={{ width: `${format.elapsed(shown.startDate, shown.endDate)}%` }} />
                        </div>
                        <p className={cn('text-[12px] font-semibold', current ? 'text-primary' : 'text-error-600')}>
                          {current ? t('superAdmin.endsIn', { when: format.inDays(shown.endDate) }) : t('subscription.status.ENDED')}
                          {request?.state === 'SCHEDULED' && ` · ${t('superAdmin.thenStarts', { plan: format.planName(request), date: format.date(request.effectiveDate) })}`}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-body-3 text-neutral-500">{t('subscription.status.PENDING_PLAN')}</p>
              )}
            </section>

            {current && !current.planId && catalogue && <CustomPlanForm cab={cab} catalogue={catalogue} onAdded={loadCatalogue} onSaved={onChange} onClose={() => setCatalogue(null)} />}

            {current && (
              <section className="flex flex-col gap-3">
                <h2 className={heading}>{t('superAdmin.usage')}</h2>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <LimitTile label={t('subscription.teamMembers')} used={cab.usage.teamMembers} unit={t('superAdmin.usedUnit')} limit={cab.limits.teamMembers} />
                  <LimitTile label={t('subscription.certificates')} used={cab.usage.certificates} unit={t('superAdmin.activeUnit')} limit={cab.limits.certificates} />
                  {(['iafApiCalls', 'supportHours'] as const).map((key) => (
                    <LimitTile key={key} label={t(`superAdmin.${key}`)} limit={cab.limits[key]} onAdd={() => (current.planId ? navigate(SUPER_ADMIN_PLANS, { state: { edit: current.planId } }) : editCustom())} />
                  ))}
                </dl>
              </section>
            )}

            <section className="flex flex-col gap-3">
              <h2 className={heading}>{t('superAdmin.history')}</h2>
              {!decided.length && <p className="text-body-3 text-neutral-500">{t('superAdmin.noReceipts')}</p>}
              {decided.map((payment) => <PaymentCard key={payment.id} payment={payment} email={cab.email} onResend={() => void resend(payment)} />)}
            </section>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ececec] px-5 py-4 sm:px-8">
            <Button variant="tertiary" className={cn('-ms-4', cab.isActive ? 'text-error-600 hover:text-error-700' : 'text-primary')} onClick={() => onActive(!cab.isActive)}>{t(cab.isActive ? 'superAdmin.deactivateAccount' : 'superAdmin.activateAccount')}</Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="text-neutral-700" onClick={onClose}>{t('common.close')}</Button>
              {current && !current.planId && <Button variant={waiting ? 'outline' : 'primary'} disabled={catalogue !== null} onClick={editCustom}>{t('superAdmin.editCustom')}</Button>}
              {waiting && (
                <>
                  <Button variant="destructive" onClick={() => setDeciding('reject')}>{t('superAdmin.reject')}</Button>
                  <Button onClick={() => setDeciding('approve')}>{t('superAdmin.approve')}</Button>
                </>
              )}
            </div>
          </footer>

          <ConfirmDialog
            open={deciding !== null}
            title={t(deciding === 'reject' ? 'superAdmin.rejectTitle' : 'superAdmin.approveTitle')}
            description={
              deciding === 'reject'
                ? t('superAdmin.rejectBody')
                : request?.effectiveDate
                  ? t('superAdmin.approveLater', { plan: format.planName(request), date: format.date(request.effectiveDate) })
                  : t(current ? 'superAdmin.approveReplace' : 'superAdmin.approveNow', { plan: request && format.planName(request), current: current && format.planName(current) })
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

/** One limit of the plan. Without `used` nothing counts it yet, so only the limit is shown. */
function LimitTile({ label, used, unit, limit, onAdd }: { label: string; used?: number; unit?: string; limit: number | null; onAdd?: () => void }) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const missing = used === undefined && limit === 0
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5 rounded-[12px] border p-4', missing ? 'border-dashed border-[#d6dbe8] bg-[#fafbfd]' : 'border-[#ececec]')}>
      <dt className="text-[12px] text-neutral-600">{label}</dt>
      <dd className={missing ? 'text-[15px] font-semibold text-neutral-500' : 'text-[20px] font-bold text-[#0b1f5c]'}>
        {missing ? t('superAdmin.notInPlan') : (used ?? format.limit(limit))}
        {unit && <span className="text-[13px] font-medium text-neutral-600"> {unit}</span>}
      </dd>
      {used !== undefined && <dd className={cn('text-[12px] font-semibold', limit !== null && used > limit ? 'text-error-600' : 'text-success-700')}>{t('superAdmin.limitOf', { limit: format.limit(limit) })}</dd>}
      {missing && <dd><button type="button" className="text-[12px] font-semibold text-primary underline underline-offset-2" onClick={onAdd}>{t('superAdmin.addToPlan')}</button></dd>}
    </div>
  )
}

const STEP_TONES = { sent: 'bg-primary text-white', good: 'bg-success-700 text-white', bad: 'bg-error-600 text-white', waiting: 'bg-warning-50 text-warning-700', plain: 'bg-[#e5e9f2] text-[#0b1f5c]' }
function Step({ n, tone, title, detail, action, children }: { n: number; tone: keyof typeof STEP_TONES; title: string; detail?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-3.5">
      <span aria-hidden className={cn('grid size-7 place-items-center rounded-full text-[12px] font-bold', STEP_TONES[tone])}>{n}</span>
      <div className="flex min-w-0 flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-neutral-900">{title}</p>
            {detail && <p className="break-words text-[12px] text-neutral-600">{detail}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    </li>
  )
}

/** One receipt from the upload to the email about the decision. `startsOn` is there while it waits for one. */
function PaymentCard({ payment, email, startsOn, onResend }: { payment: ReceiptRecord; email: string; startsOn?: string; onResend?: () => void }) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const approved = payment.status === 'APPROVED'
  const by = { name: payment.reviewedBy ?? '—' }
  const facts = [
    format.price({ price: payment.amount, currency: payment.currency, billingPeriod: payment.billingPeriod }),
    payment.startDate && `${format.date(payment.startDate)} – ${format.date(payment.endDate)}`,
    startsOn && `${t('subscription.startsOn')}: ${startsOn}`,
  ].filter(Boolean)
  return (
    <article className={cn('overflow-hidden rounded-[12px] border', startsOn ? 'border-warning-200' : 'border-[#ececec]')}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#ececec] bg-[#f8f9fc] px-5 py-3.5">
        <p className="min-w-0 text-[14px] text-neutral-600"><b className="font-bold text-neutral-900"><bdi>{format.planName(payment)}</bdi></b> · {facts.join(' · ')}</p>
        <StatusPill status={payment.status} className="rounded-full py-1" />
      </div>
      <ol className="flex flex-col gap-[18px] px-5 py-[18px]">
        <Step n={1} tone="sent" title={t('superAdmin.receiptUploaded')} detail={format.dateTime(payment.submittedAt)}>
          <SentPayment url={receiptLink(payment.id, 'admin')} name={payment.receiptName} details={payment.bankDetails} />
        </Step>
        {startsOn ? (
          <Step n={2} tone="waiting" title={payment.selection ? t('superAdmin.expected', { total: format.money(payment.amount, payment.currency) }) : t('superAdmin.waitingForYou')}>
            {payment.selection && <SelectionSummary selection={payment.selection} />}
          </Step>
        ) : payment.reviewedAt && (
          <Step
            n={2}
            tone={approved ? 'good' : 'bad'}
            title={t(approved ? 'superAdmin.planApprovedBy' : 'superAdmin.receiptRejectedBy', by)}
            detail={[format.date(payment.reviewedAt), approved && payment.startDate && t('superAdmin.activeFrom', { date: format.date(payment.startDate) }), payment.rejectionReason && `${t('superAdmin.reason')}: ${payment.rejectionReason}`].filter(Boolean).join(' · ')}
          />
        )}
        {payment.reviewedAt && (payment.emailError || payment.emailSentAt) && (
          <Step
            n={3}
            tone={payment.emailError ? 'bad' : 'plain'}
            title={t(payment.emailError ? 'superAdmin.emailFailed' : approved ? 'superAdmin.approvalEmail' : 'superAdmin.rejectionEmail')}
            detail={!payment.emailError && <>{format.date(payment.emailSentAt)} · {t('superAdmin.emailTo')} <bdi>{email}</bdi></>}
            action={onResend && <Button variant="tertiary" className="text-[13px] text-primary" onClick={onResend}>{t('superAdmin.resend')}</Button>}
          />
        )}
      </ol>
    </article>
  )
}

/** Changes the modules and limits of one CAB's custom plan, at once and for that CAB only. */
function CustomPlanForm({ cab, catalogue, onAdded, onSaved, onClose }: { cab: CabDetails; catalogue: CatalogueModule[]; onAdded: () => Promise<void>; onSaved: (cab: CabDetails) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { teamMembers: teamLimit, certificates: certificateLimit, iafApiCalls, supportHours } = cab.limits
  const [form, setForm] = useState({ modules: cab.modules, teamLimit, certificateLimit, iafApiCalls, supportHours })
  const [busy, setBusy] = useState(false)
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    section.current?.scrollIntoView({ block: 'start' }) // it opens from the foot of the pop-up
  }, [])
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
    <section ref={section} aria-label={t('superAdmin.editCustom')} className="flex flex-col gap-4 rounded-[var(--radius-sm)] border border-neutral-100 p-4">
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
