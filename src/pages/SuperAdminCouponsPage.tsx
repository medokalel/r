/** Super Admin: coupons that take a percentage off a CAB's plan, and emailing them to CABs. */
import { useEffect, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { AddCircleIcon, AppIcon } from '@/components/icons'
import { StatusPill } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { DatePicker } from '@/components/ui/DatePicker'
import { ErrorState } from '@/components/ui/ErrorState'
import { FormField } from '@/components/ui/FormField'
import { TextField } from '@/components/ui/TextField'
import { Toggle } from '@/components/ui/Toggle'
import { useDirection } from '@/context/DirectionContext'
import { listCabs, listCoupons, saveCoupon, sendCoupon, type CabRow, type Coupon } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { isoDay } from '@/lib/timeZone'
import { toast } from '@/lib/toast'

const PAGE_SIZE = 10
const MOST_AT_ONCE = 100 // the server's limit for one sending
const isExpired = (coupon: Coupon) => Date.parse(coupon.expiresAt) <= Date.now()
/** A coupon ends with its last day in Riyadh, as its email says, wherever the Super Admin is. */
const riyadhDay = (time: string | number = Date.now()) => new Date(time).toLocaleDateString('sv-SE', { timeZone: 'Asia/Riyadh' })
const lastDay = (coupon: Coupon) => new Date(`${riyadhDay(coupon.expiresAt)}T00:00:00`)
const left = (coupon: Coupon) => coupon.usageLimit - coupon.usedCount
/** Without the letters and digits that look alike. */
const randomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 31]).join('')

export function SuperAdminCouponsPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const [data, setData] = useState<Awaited<ReturnType<typeof listCoupons>> | null>(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null)
  const [sending, setSending] = useState<Coupon | null>(null)
  const reload = () => setVersion((v) => v + 1)

  useEffect(() => {
    let stale = false
    listCoupons(page, PAGE_SIZE).then(
      (result) => {
        if (stale) return
        setData(result)
        setFailed(false)
      },
      () => !stale && setFailed(true),
    )
    return () => { stale = true }
  }, [page, version])

  const setActive = (coupon: Coupon, isActive: boolean) =>
    saveCoupon(coupon.id, { isActive }).then(() => toast.success(t('superAdmin.coupons.saved')), (error) => toast.error(getUserErrorMessage(error, t))).then(reload)

  return (
    <SuperAdminShell title={t('superAdmin.coupons.title')}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="min-w-0 max-w-[720px] text-[14px] text-neutral-500">{t('superAdmin.coupons.hint')}</p>
        <Button onClick={() => setEditing('new')} icon={<AppIcon icon={AddCircleIcon} size={20} />}>{t('superAdmin.coupons.new')}</Button>
      </div>
      {failed ? (
        <ErrorState onRetry={reload} />
      ) : (
        <section className="rounded-[16px] border border-[#ececec] bg-white py-5">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-center text-[14px] text-neutral-700">
              <thead>
                <tr className="bg-[#1236a3] text-white">
                  {['code', 'discount', 'used', 'validUntil', 'status', 'actions'].map((key) => (
                    <th key={key} scope="col" className="px-4 py-4 text-[14px] font-medium">{t(`superAdmin.coupons.${key}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data?.items.map((coupon, index) => {
                  const over = isExpired(coupon) ? 'EXPIRED' : left(coupon) <= 0 ? 'USED_UP' : null
                  return (
                    <tr key={coupon.id} className={index % 2 ? 'bg-[#f9fafc]' : undefined}>
                      <td className="max-w-[260px] px-4 py-4"><bdi dir="ltr" className="break-all font-semibold text-neutral-900">{coupon.code}</bdi></td>
                      <td className="px-4 py-4 tabular-nums"><bdi dir="ltr">{coupon.discountPercentage}%</bdi></td>
                      <td className="px-4 py-4 tabular-nums"><bdi dir="ltr">{coupon.usedCount} / {coupon.usageLimit}</bdi></td>
                      <td className="whitespace-nowrap px-4 py-4">{format.date(lastDay(coupon).toISOString())}</td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-center gap-1.5">
                          <Toggle checkedRight checked={coupon.isActive} label={t(coupon.isActive ? 'superAdmin.active' : 'superAdmin.coupons.off')} aria-label={`${coupon.code}: ${t('superAdmin.active')}`} onChange={(isActive) => void setActive(coupon, isActive)} />
                          {over && <StatusPill status={over} />}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex justify-center gap-2">
                          <Button size="sm" disabled={!coupon.isActive || over !== null} onClick={() => setSending(coupon)}>{t('superAdmin.coupons.send')}</Button>
                          <Button size="sm" variant="outline" onClick={() => setEditing(coupon)}>{t('common.edit')}</Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {!data?.items.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">{t(data ? 'superAdmin.coupons.empty' : 'common.loading')}</td></tr>}
              </tbody>
            </table>
          </div>
          {data && data.pagination.totalPages > 1 && <TablePagination page={page} totalPages={data.pagination.totalPages} onPageChange={setPage} className="mt-5 px-5" />}
        </section>
      )}
      {editing && (
        <CouponDialog
          coupon={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
      {sending && <SendDialog coupon={sending} onClose={() => setSending(null)} />}
    </SuperAdminShell>
  )
}

function Frame({ title, hint, busy, action, onSubmit, onClose, children }: { title: string; hint?: string; busy: boolean; action: ReactNode; onSubmit: () => void; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  return (
    <Dialog.Root open onOpenChange={(next) => !next && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content dir={dir} aria-describedby={undefined} className="fixed start-1/2 top-1/2 z-40 w-[min(560px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-md)] bg-white focus:outline-none rtl:translate-x-1/2">
          <form
            noValidate
            className="flex max-h-[90vh] flex-col max-sm:h-full max-sm:max-h-none"
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy) onSubmit()
            }}
          >
            <div className="border-b border-[#ececec] px-6 py-4">
              <Dialog.Title className="break-words text-[20px] font-semibold text-neutral-900">{title}</Dialog.Title>
              {hint && <p className="mt-1 text-body-3 text-neutral-600">{hint}</p>}
            </div>
            <div className="flex flex-col gap-4 overflow-y-auto p-6 max-sm:flex-1">{children}</div>
            <div className="flex justify-end gap-3 border-t border-neutral-100 px-6 py-4">
              <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button>
              {action}
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function CouponDialog({ coupon, onClose, onSaved }: { coupon: Coupon | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const [form, setForm] = useState(() => ({
    code: coupon?.code ?? randomCode(),
    percent: coupon ? String(coupon.discountPercentage) : '',
    uses: coupon ? String(coupon.usageLimit) : '',
    until: coupon ? lastDay(coupon) : (null as Date | null),
  }))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const patch = (fields: Partial<typeof form>) => setForm((old) => ({ ...old, ...fields }))

  // the same rules as the server's
  const errors = {
    code: /^\S{2,100}$/.test(form.code.trim()) ? undefined : t('superAdmin.coupons.badCode'),
    percent: /^\d{1,2}(\.\d{1,2})?$/.test(form.percent.trim()) && Number(form.percent) > 0 && Number(form.percent) <= 99 ? undefined : t('superAdmin.coupons.badPercent'),
    uses: /^\d{1,9}$/.test(form.uses.trim()) && Number(form.uses) >= Math.max(1, coupon?.usedCount ?? 0) ? undefined : t('superAdmin.coupons.badUses', { min: Math.max(1, coupon?.usedCount ?? 0) }),
    until: form.until && isoDay(form.until) >= riyadhDay() ? undefined : t('superAdmin.coupons.badDate'),
  }
  const shown: Partial<typeof errors> = tried ? errors : {}

  const save = async () => {
    setTried(true)
    if (!form.until || Object.values(errors).some(Boolean)) return
    setBusy(true)
    try {
      await saveCoupon(coupon?.id ?? null, { code: form.code.trim(), discountPercentage: Number(form.percent), usageLimit: Number(form.uses), expiresAt: `${isoDay(form.until)}T23:59:59+03:00` })
      toast.success(t('superAdmin.coupons.saved'))
      onSaved()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      setBusy(false)
    }
  }

  return (
    <Frame
      title={coupon ? t('superAdmin.coupons.edit', { code: coupon.code }) : t('superAdmin.coupons.new')}
      hint={coupon ? t('superAdmin.coupons.editHint') : undefined}
      busy={busy}
      onSubmit={() => void save()}
      onClose={onClose}
      action={<Button type="submit" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</Button>}
    >
      <TextField id="coupon-code" label={t('superAdmin.coupons.code')} required dir="ltr" maxLength={100} autoComplete="off" value={form.code} error={shown.code} onChange={(event) => patch({ code: event.target.value.toUpperCase() })} />
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <TextField id="coupon-percent" label={t('superAdmin.coupons.discountField')} required inputMode="decimal" value={form.percent} error={shown.percent} onChange={(event) => patch({ percent: event.target.value })} />
        <TextField id="coupon-uses" label={t('superAdmin.coupons.usesField')} required inputMode="numeric" value={form.uses} error={shown.uses} onChange={(event) => patch({ uses: event.target.value })} />
      </div>
      <FormField label={t('superAdmin.coupons.validUntil')} required>
        <div role="group" aria-label={t('superAdmin.coupons.validUntil')}>
          <DatePicker value={form.until} onChange={(date) => patch({ until: date })} />
          {shown.until && <p role="alert" className="mt-1 text-small-light text-error-500">{shown.until}</p>}
        </div>
      </FormField>
      <p className="text-[13px] text-neutral-500">{t('superAdmin.coupons.rules')}</p>
    </Frame>
  )
}

/** The CABs to email it to. A search only narrows the list: who was chosen before stays chosen. */
function SendDialog({ coupon, onClose }: { coupon: Coupon; onClose: () => void }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [cabs, setCabs] = useState<CabRow[] | null>(null)
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let stale = false
    const timer = setTimeout(() => {
      listCabs({ search: search.trim(), limit: '100' }).then(
        ({ items }) => !stale && setCabs(items.filter((cab) => cab.isActive && cab.email)),
        (error) => !stale && toast.error(getUserErrorMessage(error, t)),
      )
    }, 300)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [search, t])

  const all = Boolean(cabs?.length) && cabs!.every((cab) => chosen.includes(cab.id))
  const toggleAll = () => {
    const ids = cabs!.map((cab) => cab.id)
    setChosen((old) => (all ? old.filter((id) => !ids.includes(id)) : [...new Set([...old, ...ids])]))
  }
  const send = async () => {
    if (!chosen.length || chosen.length > MOST_AT_ONCE) return
    setBusy(true)
    try {
      const { sent, failed } = await sendCoupon(coupon.id, chosen)
      if (sent) toast.success(t('superAdmin.coupons.sent', { n: sent }))
      if (failed.length) toast.error(t('superAdmin.coupons.notSent', { names: failed.join(', ') }))
      onClose()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      setBusy(false)
    }
  }

  return (
    <Frame
      title={t('superAdmin.coupons.sendTitle', { code: coupon.code })}
      hint={t('superAdmin.coupons.sendHint', { percent: coupon.discountPercentage })}
      busy={busy}
      onSubmit={() => void send()}
      onClose={onClose}
      action={<Button type="submit" disabled={busy || !chosen.length || chosen.length > MOST_AT_ONCE}>{busy ? t('superAdmin.coupons.sending') : t('superAdmin.coupons.sendTo', { n: chosen.length })}</Button>}
    >
      <TextField id="coupon-cabs" type="search" label={t('common.search')} placeholder={t('superAdmin.searchHint')} value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()} />
      {chosen.length > MOST_AT_ONCE
        ? <Alert tone="warning" title={t('superAdmin.coupons.tooMany', { n: MOST_AT_ONCE })} />
        : chosen.length > left(coupon) && <Alert tone="warning" title={t('superAdmin.coupons.fewUses', { n: left(coupon) })} />}
      {!cabs?.length ? (
        <p className="py-6 text-center text-body-sm text-neutral-500">{t(cabs ? 'superAdmin.empty' : 'common.loading')}</p>
      ) : (
        <div>
          <label className="flex cursor-pointer items-center gap-3 border-b border-neutral-200 px-1 pb-3 text-body-sm font-semibold text-neutral-900">
            <Checkbox checked={all} onChange={toggleAll} />
            {t('superAdmin.coupons.all', { n: cabs.length })}
          </label>
          <ul className="max-h-[320px] divide-y divide-neutral-100 overflow-y-auto">
            {cabs.map((cab) => (
              <li key={cab.id}>
                <label className="flex cursor-pointer items-center gap-3 px-1 py-2.5">
                  <Checkbox checked={chosen.includes(cab.id)} onChange={() => setChosen((old) => (old.includes(cab.id) ? old.filter((id) => id !== cab.id) : [...old, cab.id]))} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body-sm font-medium text-neutral-900">{cab.name || cab.email}</span>
                    <bdi dir="ltr" className="block truncate text-caption text-neutral-500">{cab.email}</bdi>
                  </span>
                  <StatusPill status={cab.status} />
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Frame>
  )
}
