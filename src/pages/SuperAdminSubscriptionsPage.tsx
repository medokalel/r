/** Super Admin: every registered CAB with its plan, status and dates, and the decision on each receipt. */
import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { Card, Facts, StatusPill } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { SelectField } from '@/components/ui/Select'
import { TextField, Textarea } from '@/components/ui/TextField'
import { approveReceipt, getCab, listCabs, openReceipt, rejectReceipt, resendDecisionEmail, type CabDetails, type ReceiptRecord } from '@/lib/api/subscriptionApi'
import { useDirection } from '@/context/DirectionContext'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import type { CabStatus } from '@/lib/subscription/access'
import { toast } from '@/lib/toast'

const STATUSES: CabStatus[] = ['PENDING_REVIEW', 'PENDING_PLAN', 'REJECTED', 'ACTIVE_ONBOARDING', 'ACTIVE', 'ENDED']
type Page = Awaited<ReturnType<typeof listCabs>>

export function SuperAdminSubscriptionsPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<CabStatus | ''>('')
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<Page | null>(null)
  const [failed, setFailed] = useState(false)
  const [openCab, setOpenCab] = useState<CabDetails | null>(null)
  const reload = () => setVersion((v) => v + 1)

  useEffect(() => {
    let stale = false
    const timer = setTimeout(() => {
      listCabs({ search, status, page }).then(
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
  }, [search, status, page, version])

  const open = (id: string) => getCab(id).then(setOpenCab, (error) => toast.error(getUserErrorMessage(error, t)))

  return (
    <SuperAdminShell>
      <h1 className="text-h2 text-neutral-900">{t('superAdmin.cabs')}</h1>
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField id="cab-search" label={t('common.search')} type="search" placeholder={t('superAdmin.searchHint')} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} />
          <SelectField
            id="cab-status"
            label={t('superAdmin.status')}
            value={status || 'ALL'}
            onChange={(value) => { setStatus(value === 'ALL' ? '' : (value as CabStatus)); setPage(1) }}
            options={[{ value: 'ALL', label: t('superAdmin.all') }, ...STATUSES.map((s) => ({ value: s, label: t(`subscription.status.${s}`) }))]}
          />
        </div>
      </Card>
      {failed ? (
        <ErrorState onRetry={reload} />
      ) : (
        <Card className="relative overflow-x-auto p-0">
          <table className="w-full min-w-[860px] text-start text-body-3">
            <thead>
              <tr className="border-b border-neutral-100 text-[12px] text-neutral-500">
                {['cab', 'status', 'currentPlan', 'request', 'start', 'end', 'registered'].map((key) => (
                  <th key={key} scope="col" className="px-4 py-3 text-start font-medium">{t(`superAdmin.columns.${key}`)}</th>
                ))}
                <th scope="col"><span className="sr-only">{t('superAdmin.open')}</span></th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((cab) => {
                const shown = cab.current ?? cab.ended
                return (
                  <tr key={cab.id} className="border-b border-neutral-50 last:border-0">
                    <td className="max-w-[240px] px-4 py-3">
                      <span className="block truncate text-body-3-medium text-neutral-900">{cab.name || cab.email || '—'}</span>
                      <span className="block truncate text-[12px] text-neutral-500">{cab.email}</span>
                    </td>
                    <td className="px-4 py-3"><StatusPill status={cab.status} /></td>
                    <td className="px-4 py-3">{shown?.planName ?? '—'}</td>
                    <td className="px-4 py-3">
                      {cab.request ? (
                        <span className="flex flex-col items-start gap-1">{cab.request.planName}<StatusPill status={cab.request.state} /></span>
                      ) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{format.date(shown?.startDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{shown && !shown.endDate ? t('subscription.noEnd') : format.date(shown?.endDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{format.date(cab.registeredAt)}</td>
                    <td className="px-4 py-3">
                      <Button size="sm" variant={cab.request?.state === 'PENDING' ? 'primary' : 'secondary'} onClick={() => void open(cab.id)}>
                        {t(cab.request?.state === 'PENDING' ? 'superAdmin.review' : 'superAdmin.open')}
                      </Button>
                    </td>
                  </tr>
                )
              })}
              {(!data || !data.items.length) && (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">{data ? t('superAdmin.empty') : t('common.loading')}</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
      {data && data.pagination.totalPages > 1 && <TablePagination page={page} totalPages={data.pagination.totalPages} onPageChange={setPage} />}
      {openCab && <CabDialog cab={openCab} onChange={(cab) => { setOpenCab(cab); reload() }} onClose={() => setOpenCab(null)} />}
    </SuperAdminShell>
  )
}

function CabDialog({ cab, onChange, onClose }: { cab: CabDetails; onChange: (cab: CabDetails) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const format = useSubscriptionFormat()
  const [deciding, setDeciding] = useState<'approve' | 'reject' | null>(null)
  const [reason, setReason] = useState('')
  const { request, current, ended } = cab
  const waiting = request?.state === 'PENDING' ? cab.payments.find((p) => p.id === request.paymentId) : undefined
  const fail = (error: unknown) => toast.error(getUserErrorMessage(error, t))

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
            <StatusPill status={cab.status} />
            <Button className="ms-auto" size="sm" variant="secondary" onClick={onClose}>{t('common.close')}</Button>
          </div>
          <Facts
            items={[
              [t('superAdmin.contact'), [cab.contactName, cab.email].filter(Boolean).join(' · ') || '—'],
              [t('superAdmin.columns.registered'), format.date(cab.registeredAt)],
              [t('subscription.teamMembers'), `${cab.usage.teamMembers} / ${format.limit(cab.limits.teamMembers)}`],
              [t('superAdmin.columns.currentPlan'), (current ?? ended)?.planName ?? '—'],
              [t('superAdmin.columns.start'), format.date((current ?? ended)?.startDate)],
              [t('superAdmin.columns.end'), current && !current.endDate ? t('subscription.noEnd') : format.date((current ?? ended)?.endDate)],
              ...(request
                ? ([
                    [t('subscription.requestedPlan'), request.planName],
                    [t('subscription.price'), format.price(request)],
                    [t('subscription.startsOn'), request.effectiveDate ? format.date(request.effectiveDate) : t('subscription.onApproval')],
                  ] as [string, string][])
                : []),
            ]}
          />
          {waiting && (
            <div className="flex flex-wrap gap-3 rounded-[var(--radius-sm)] bg-warning-50 p-4">
              <Button variant="secondary" onClick={() => void openReceipt(waiting.id, 'admin').catch(fail)}>{t('subscription.viewReceipt')}</Button>
              <Button onClick={() => setDeciding('approve')}>{t('superAdmin.approve')}</Button>
              <Button variant="destructive" onClick={() => setDeciding('reject')}>{t('superAdmin.reject')}</Button>
            </div>
          )}
          <div>
            <h2 className="mb-3 text-body-2-semibold text-neutral-900">{t('superAdmin.history')}</h2>
            {!cab.payments.length && <p className="text-body-3 text-neutral-500">{t('superAdmin.noReceipts')}</p>}
            <ul className="flex flex-col gap-3">
              {cab.payments.map((payment) => (
                <li key={payment.id} className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-neutral-100 p-4 text-body-3 text-neutral-700">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-body-3-medium text-neutral-900">{payment.planName}</span>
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
                  ? t('superAdmin.approveLater', { plan: request.planName, date: format.date(request.effectiveDate) })
                  : t('superAdmin.approveNow', { plan: request?.planName })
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
