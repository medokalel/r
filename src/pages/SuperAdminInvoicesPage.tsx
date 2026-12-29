/** Super Admin: every payment for a subscription with its invoice, what they add up to, and where the revenue comes from. */
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { Card } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker'
import { ErrorState } from '@/components/ui/ErrorState'
import { FormField } from '@/components/ui/FormField'
import { SelectField } from '@/components/ui/Select'
import { TextField } from '@/components/ui/TextField'
import { useDirection } from '@/context/DirectionContext'
import { downloadSubscriptionInvoicePdf, subscriptionReceiptNumber } from '@/lib/api/agreementPdfGenerator'
import { listSubscriptionInvoices, type SubscriptionInvoice } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { byMonth, ranking, totalsOf } from '@/lib/subscription/revenue'
import { isoDay, isoToday } from '@/lib/timeZone'
import { toast } from '@/lib/toast'

const PAGE_SIZE = 10
const planKey = (row: SubscriptionInvoice) => (row.planId ? row.planName : 'CUSTOM')
/** A calendar day as a moment that is on that day everywhere. */
const noon = (day: string | null) => day && `${day}T12:00:00`

export function SuperAdminInvoicesPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const [rows, setRows] = useState<SubscriptionInvoice[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const [filters, setFilters] = useState({ search: '', plan: 'ALL', currency: '', dates: { from: null, to: null } as DateRange })
  const [page, setPage] = useState(1)
  const [downloading, setDownloading] = useState('')
  const filter = (change: Partial<typeof filters>) => {
    setFilters((old) => ({ ...old, ...change }))
    setPage(1)
  }

  useEffect(() => {
    listSubscriptionInvoices().then(
      (result) => {
        setRows(result)
        setFailed(false)
      },
      () => setFailed(true),
    )
  }, [version])

  const currencies = [...new Set(rows?.map((row) => row.currency))]
  const currency = filters.currency || currencies[0] || 'USD' // amounts of two currencies are never added up
  const plans = useMemo(() => [...new Map(rows?.map((row) => [planKey(row), row]))], [rows])
  const shown = useMemo(() => {
    const search = filters.search.trim().toLowerCase()
    const from = filters.dates.from && isoDay(filters.dates.from), to = filters.dates.to && isoDay(filters.dates.to)
    return (rows ?? []).filter((row) =>
      row.currency === currency
      && (filters.plan === 'ALL' || planKey(row) === filters.plan)
      && (!from || row.date >= from) && (!to || row.date <= to)
      && (!search || [row.number, row.cabName, row.cabEmail].some((text) => text?.toLowerCase().includes(search))))
  }, [rows, filters, currency])

  const totals = totalsOf(shown)
  const money = (amount: number) => format.money(amount, currency)
  const pages = Math.ceil(shown.length / PAGE_SIZE)
  const download = (id: string, number: string, lang: 'en' | 'ar', receipt: boolean) => {
    setDownloading(id)
    downloadSubscriptionInvoicePdf({ id, number }, lang, receipt)
      .catch((error: unknown) => toast.error(getUserErrorMessage(error, t)))
      .finally(() => setDownloading(''))
  }

  if (failed) return <SuperAdminShell title={t('superAdmin.invoices.title')}><ErrorState onRetry={() => setVersion((v) => v + 1)} /></SuperAdminShell>
  return (
    <SuperAdminShell title={t('superAdmin.invoices.title')}>
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 [&_label]:block">
          <TextField id="invoice-search" label={t('common.search')} type="search" placeholder={t('superAdmin.invoices.searchHint')} value={filters.search} onChange={(event) => filter({ search: event.target.value })} />
          <SelectField
            id="invoice-plan"
            label={t('subscription.plan')}
            value={filters.plan}
            onChange={(plan) => filter({ plan })}
            options={[{ value: 'ALL', label: t('superAdmin.allPlans') }, ...plans.map(([value, row]) => ({ value, label: format.planName(row) }))]}
          />
          <FormField label={t('superAdmin.invoices.issued')}><DateRangePicker value={filters.dates} onChange={(dates) => filter({ dates })} /></FormField>
          {currencies.length > 1 && <SelectField id="invoice-currency" label={t('superAdmin.currency')} value={currency} onChange={(value) => filter({ currency: value })} options={currencies.map((c) => ({ value: c, label: c }))} />}
        </div>
      </Card>

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {([['total', money(totals.total)], ['revenue', money(totals.revenue)], ['tax', money(totals.tax)], ['count', totals.count]] as const).map(([key, value]) => (
          <div key={key} className="flex min-w-0 flex-col rounded-[16px] border border-[#ececec] bg-white p-5">
            <dt className="text-[14px] font-medium text-neutral-700">{t(`superAdmin.invoices.${key}`)}</dt>
            <dd className="mt-2 break-words text-[26px] font-semibold leading-tight text-neutral-900">{rows ? value : '—'}</dd>
            <dd className="mt-1 text-[12px] text-neutral-500">{t(`superAdmin.invoices.${key}Hint`)}</dd>
          </div>
        ))}
      </dl>

      {shown.length > 0 && (
        <>
          <MonthChart rows={shown} last={(filters.dates.to ? isoDay(filters.dates.to) : isoToday()).slice(0, 7)} money={money} currency={currency} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Ranking title={t('superAdmin.invoices.byPlan')} rows={shown} keyOf={planKey} nameOf={format.planName} money={money} />
            <Ranking title={t('superAdmin.invoices.byCab')} rows={shown} keyOf={(row) => row.cabId} nameOf={(row) => row.cabName || row.cabEmail} money={money} />
          </div>
        </>
      )}

      <section className="rounded-[16px] border border-[#ececec] bg-white py-5">
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1080px] border-collapse text-center text-[14px] text-neutral-700">
            <thead>
              <tr className="bg-[#1236a3] text-white">
                {['number', 'cab', 'plan', 'period', 'issued', 'revenue', 'tax', 'total'].map((key) => (
                  <th key={key} scope="col" className="px-4 py-4 text-[14px] font-medium">{t(`superAdmin.invoices.columns.${key}`)}</th>
                ))}
                <th scope="col"><span className="sr-only">{t('superAdmin.invoices.download')}</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row, index) => (
                <tr key={row.id} className={index % 2 ? 'bg-[#f9fafc]' : undefined}>
                  <td className="whitespace-nowrap px-4 py-4">{row.number ? <bdi className="text-body-3-medium text-neutral-900">{row.number}</bdi> : <span className="text-[12px] text-neutral-500">{t('superAdmin.invoices.noInvoice')}</span>}</td>
                  <td className="max-w-[220px] px-4 py-4">
                    <span className="block truncate text-body-3-medium text-neutral-900">{row.cabName || '—'}</span>
                    <span dir="ltr" className="block truncate text-[12px] text-neutral-500">{row.cabEmail}</span>
                  </td>
                  <td className="px-4 py-4">
                    <span className="block">{format.planName(row)}</span>
                    <span className="block text-[12px] text-neutral-500">{t(`superAdmin.invoices.${row.billingPeriod}`)}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">{format.date(noon(row.from))} – {format.date(noon(row.to))}</td>
                  <td className="whitespace-nowrap px-4 py-4">{format.date(noon(row.date))}</td>
                  <td className="whitespace-nowrap px-4 py-4 tabular-nums">{money(row.revenue)}</td>
                  <td className="whitespace-nowrap px-4 py-4 tabular-nums">{money(row.tax)}</td>
                  <td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums text-neutral-900">{money(row.total)}</td>
                  <td className="px-4 py-4">
                    {row.number && <PdfMenu number={row.number} loading={downloading === row.id} disabled={downloading !== ''} onPick={(number, lang, receipt) => download(row.id, number, lang, receipt)} />}
                  </td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-500">{t(rows ? 'superAdmin.invoices.empty' : 'common.loading')}</td></tr>}
            </tbody>
          </table>
        </div>
        {pages > 1 && <TablePagination page={page} totalPages={pages} onPageChange={setPage} className="mt-5 px-5" />}
      </section>
    </SuperAdminShell>
  )
}

function PdfMenu({ number, loading, disabled, onPick }: { number: string; loading: boolean; disabled: boolean; onPick: (number: string, lang: 'en' | 'ar', receipt: boolean) => void }) {
  const { t } = useTranslation()
  const items = [false, true].flatMap((receipt) => (['en', 'ar'] as const).map((lang) => ({
    key: `${receipt}${lang}`, disabled, onSelect: () => onPick(number, lang, receipt),
    label: `${receipt ? subscriptionReceiptNumber(number) : number} · ${t(`cab.invoices.register.${lang === 'en' ? 'pdfEnglish' : 'pdfArabic'}`)}`,
  })))
  return <ActionMenu label={t(loading ? 'common.loading' : 'superAdmin.invoices.pdf')} items={items} />
}

type Money = (amount: number) => string

function MonthChart({ rows, last, money, currency }: { rows: SubscriptionInvoice[]; last: string; money: Money; currency: string }) {
  const { t, i18n } = useTranslation()
  const rtl = useDirection().dir === 'rtl'
  const data = byMonth(rows, last)
  const locale = i18n.language.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB'
  const name = (month: string, style: 'short' | 'long') => new Intl.DateTimeFormat(locale, { month: style, year: style === 'long' ? 'numeric' : '2-digit', timeZone: 'UTC' }).format(new Date(`${month}-01`))
  const tick = new Intl.NumberFormat('en-US', Math.max(...data.map((m) => m.revenue)) >= 10_000 ? { notation: 'compact' } : {})
  const axis = { axisLine: false, tickLine: false, tick: { fontSize: 12, fill: '#737373' } } as const
  return (
    <Card title={t('superAdmin.invoices.byMonth')}>
      <p className="mb-3 text-[13px] text-neutral-500">{t('superAdmin.invoices.byMonthHint', { currency })}</p>
      <div aria-hidden dir="ltr" className="h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="#ececec" />
            <XAxis dataKey="month" reversed={rtl} tickFormatter={(month: string) => name(month, 'short')} minTickGap={4} {...axis} />
            <YAxis orientation={rtl ? 'right' : 'left'} width={56} tickFormatter={(value: number) => tick.format(value)} {...axis} />
            <Tooltip
              cursor={{ fill: '#f3f5ff' }}
              content={({ active, payload }) => {
                const month = payload?.[0]?.payload as (typeof data)[number] | undefined
                return active && month ? (
                  <div dir={rtl ? 'rtl' : 'ltr'} className="rounded-[10px] border border-[#ececec] bg-white px-3 py-2 text-[12px] text-neutral-600 shadow-md">
                    <p className="mb-1 font-semibold text-neutral-900">{name(month.month, 'long')}</p>
                    {(['revenue', 'tax', 'total'] as const).map((key) => <p key={key} className="flex justify-between gap-6"><span>{t(`superAdmin.invoices.${key}`)}</span><b className="font-semibold text-neutral-900">{money(month[key])}</b></p>)}
                    <p className="flex justify-between gap-6"><span>{t('superAdmin.invoices.count')}</span><b className="font-semibold text-neutral-900">{month.count}</b></p>
                  </div>
                ) : null
              }}
            />
            <Bar dataKey="revenue" fill="#1236a3" radius={[4, 4, 0, 0]} maxBarSize={24} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="sr-only">{data.map((m) => <li key={m.month}>{name(m.month, 'long')}: {money(m.revenue)}</li>)}</ul>
    </Card>
  )
}

function Ranking({ title, rows, keyOf, nameOf, money }: { title: string; rows: SubscriptionInvoice[]; keyOf: (row: SubscriptionInvoice) => string; nameOf: (row: SubscriptionInvoice) => string; money: Money }) {
  const { t } = useTranslation()
  const groups = ranking(rows, keyOf)
  const most = Math.max(...groups.map((g) => g.revenue), 0.01)
  return (
    <Card title={title}>
      <ul className="flex flex-col gap-4">
        {groups.map((group) => (
          <li key={group.key}>
            <p className="mb-1.5 flex items-baseline justify-between gap-4 text-[14px]">
              <span className="min-w-0 truncate text-neutral-700"><bdi>{group.row ? nameOf(group.row) : t('superAdmin.invoices.others')}</bdi> <span className="text-[12px] text-neutral-500">({group.count})</span></span>
              <b className="shrink-0 font-semibold text-neutral-900">{money(group.revenue)}</b>
            </p>
            <div aria-hidden className="h-2 rounded-full bg-[#e7ebf6]"><div className="h-2 rounded-full bg-primary" style={{ width: `${(group.revenue / most) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
