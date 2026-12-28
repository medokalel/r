/** Super Admin: create, edit, switch off and delete plans, and choose what each one includes. */
import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { AddCircleIcon, AppIcon, CertificateBadgeIcon, CrownIcon, SettingsIcon, WalletIcon } from '@/components/icons'
import { LimitFields, ModulePicker, PriceField } from '@/components/subscription/PlanFields'
import { PricingForm } from '@/components/subscription/PricingForm'
import { Card, IconTile, LimitGrid, ModuleChips } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { TextField, Textarea } from '@/components/ui/TextField'
import { Toggle } from '@/components/ui/Toggle'
import { useDirection } from '@/context/DirectionContext'
import { deletePlan, getPricing, listPlans, priceFor, savePlan, type AdminPlan, type Pricing } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { allModules, type CatalogueModule } from '@/lib/subscription/access'
import { isPrice, toPrice, useSubscriptionFormat, yearlyFor } from '@/lib/subscription/format'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

export function SuperAdminPlansPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const [data, setData] = useState<{ plans: AdminPlan[]; catalogue: CatalogueModule[]; pricing: Pricing } | null>(null)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState<AdminPlan | 'new' | null>(null)
  const asked = (useLocation().state as { edit?: string } | null)?.edit // "Add to plan" in a CAB's details
  const [deleting, setDeleting] = useState<AdminPlan | null>(null)

  const load = (open?: string) =>
    Promise.all([listPlans(), getPricing()]).then(
      ([result, pricing]) => {
        setData({ ...result, pricing })
        setFailed(false)
        const plan = result.plans.find((one) => one.id === open)
        if (plan) setEditing(plan)
      },
      () => setFailed(true),
    )
  useEffect(() => {
    void load(asked)
  }, [asked])
  const act = (work: Promise<unknown>, done: string) =>
    work.then(() => toast.success(t(done)), (error) => toast.error(getUserErrorMessage(error, t))).then(() => load())

  return (
    <SuperAdminShell title={t('superAdmin.plans')}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[28px] font-bold leading-tight text-neutral-900">{t('superAdmin.plansTitle')}</h2>
          <p className="mt-1 text-[14px] text-neutral-500">{t('superAdmin.plansHint')}</p>
        </div>
        <Button onClick={() => setEditing('new')} disabled={!data} icon={<AppIcon icon={AddCircleIcon} size={20} />}>{t('superAdmin.newPlan')}</Button>
      </div>
      {failed && <ErrorState onRetry={() => void load()} />}
      {!data && !failed && <Card>{t('common.loading')}</Card>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.plans.map((plan) => (
          <Card key={plan.id} className="flex flex-col gap-5">
            <div className="flex items-start gap-3">
              <IconTile icon={CrownIcon} />
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-body-1-semibold text-neutral-900">{plan.name}</h3>
                <p className="text-[12px] text-neutral-500">{t('superAdmin.used', { count: plan.subscriptions })}</p>
              </div>
              <Toggle checkedRight checked={plan.isActive} label={t(plan.isActive ? 'superAdmin.active' : 'superAdmin.hidden')} aria-label={`${plan.name}: ${t('superAdmin.offered')}`} onChange={(isActive) => void act(savePlan(plan.id, { isActive }), 'superAdmin.planSaved')} />
            </div>
            {plan.description && <p className="whitespace-pre-line break-words text-body-3 text-neutral-600">{plan.description}</p>}
            <dl className="grid grid-cols-2 gap-3">
              {(['MONTHLY', 'YEARLY'] as const).map((period) => {
                const price = priceFor(plan, period)
                return (
                  <div key={period} className="min-w-0">
                    <dt className="text-[12px] text-neutral-500">{t(`superAdmin.${period === 'MONTHLY' ? 'monthly' : 'yearly'}Price`)}</dt>
                    <dd className={cn('break-words', price ? 'text-[20px] font-bold text-neutral-900' : 'text-[14px] leading-[30px] text-neutral-500')}>{price ? format.money(price, data.pricing.currency) : t('superAdmin.notSold')}</dd>
                  </div>
                )
              })}
            </dl>
            <LimitGrid limits={plan} />
            <details className="group">
              <summary className="flex cursor-pointer items-center justify-between gap-2 text-body-3-medium text-primary">
                {t('superAdmin.modulesOn', { n: plan.modules.length, total: allModules(data.catalogue).length })}
                <span className="text-[13px] group-open:hidden">{t('superAdmin.showModules')}</span>
              </summary>
              <div className="mt-3"><ModuleChips codes={plan.modules} /></div>
            </details>
            <div className="mt-auto flex gap-2 border-t border-[#ececec] pt-4">
              <Button size="sm" variant="outline" className="flex-1" onClick={() => setEditing(plan)}>{t('common.edit')}</Button>
              {plan.subscriptions === 0 && <Button size="sm" variant="secondary" className="flex-1" onClick={() => setDeleting(plan)}>{t('common.delete')}</Button>}
            </div>
          </Card>
        ))}
      </div>
      {data && <PricingForm pricing={data.pricing} catalogue={data.catalogue} onSaved={load} />}
      {editing && data && (
        <PlanDialog
          plan={editing === 'new' ? null : editing}
          currency={data.pricing.currency}
          catalogue={data.catalogue}
          onAdded={load}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void load()
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('superAdmin.deleteTitle', { plan: deleting?.name })}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={() => act(deletePlan(deleting!.id), 'superAdmin.planDeleted').then(() => setDeleting(null))}
        onClose={() => setDeleting(null)}
      />
    </SuperAdminShell>
  )
}

function PlanDialog({ plan, currency, catalogue, onAdded, onClose, onSaved }: { plan: AdminPlan | null; currency: string; catalogue: CatalogueModule[]; onAdded: () => Promise<void>; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const [form, setForm] = useState({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    monthlyPrice: plan?.monthlyPrice ?? '',
    yearlyPrice: plan?.yearlyPrice ?? '',
    limits: plan
      ? { teamLimit: plan.teamLimit, certificateLimit: plan.certificateLimit, iafApiCalls: plan.iafApiCalls, supportHours: plan.supportHours }
      : { teamLimit: null, certificateLimit: null, iafApiCalls: 0, supportHours: 0 },
    isActive: plan?.isActive ?? true,
    modules: plan?.modules ?? [],
  })
  const [busy, setBusy] = useState(false)
  const patch = (fields: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...fields }))
  const valid = form.name.trim() && isPrice(form.monthlyPrice) && isPrice(form.yearlyPrice)

  const save = async () => {
    setBusy(true)
    const { limits, ...fields } = form
    try {
      await savePlan(plan?.id ?? null, {
        ...fields,
        ...limits,
        name: form.name.trim(),
        description: form.description.trim(),
        monthlyPrice: toPrice(form.monthlyPrice),
        yearlyPrice: toPrice(form.yearlyPrice),
      })
      toast.success(t('superAdmin.planSaved'))
      onSaved()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog.Root open onOpenChange={(next) => !next && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content dir={dir} aria-describedby={undefined} className="fixed start-1/2 top-1/2 z-40 w-[min(820px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[var(--radius-md)] bg-white focus:outline-none rtl:translate-x-1/2">
          <form
            className="flex max-h-[90vh] flex-col max-sm:h-full max-sm:max-h-none"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid && !busy) void save()
            }}
          >
            <div className="border-b border-[#ececec] px-6 py-4">
              <Dialog.Title className="text-[20px] font-semibold text-neutral-900">{plan ? t('superAdmin.editPlan', { plan: plan.name }) : t('superAdmin.newPlan')}</Dialog.Title>
              {plan && plan.subscriptions > 0 && <p className="mt-1 text-body-3 text-neutral-600">{t('superAdmin.editNote')}</p>}
            </div>
            <div className="flex flex-col gap-4 overflow-y-auto bg-[#f9fafc] p-4 max-sm:flex-1 sm:p-6">
              <Card icon={CrownIcon} title={t('superAdmin.detailsTitle')}>
                <div className="flex flex-col gap-4">
                  <TextField id="plan-name" label={t('superAdmin.name')} required maxLength={200} value={form.name} onChange={(event) => patch({ name: event.target.value })} />
                  <Textarea aria-label={t('superAdmin.description')} placeholder={t('superAdmin.description')} rows={2} maxLength={2000} value={form.description} onChange={(event) => patch({ description: event.target.value })} />
                  <div className="flex items-center justify-between gap-4 text-body-3 text-neutral-800">
                    <span>
                      {t('superAdmin.offered')}
                      <span className="block text-[13px] text-neutral-500">{t('superAdmin.offeredHint')}</span>
                    </span>
                    <Toggle size="sm" checkedRight aria-label={t('superAdmin.offered')} checked={form.isActive} onChange={(isActive) => patch({ isActive })} />
                  </div>
                </div>
              </Card>
              <Card icon={WalletIcon} title={t('superAdmin.priceTitle')} hint={t('superAdmin.emptyPriceHint')}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <PriceField id="plan-monthly" label={`${t('superAdmin.monthlyPrice')} (${currency})`} value={form.monthlyPrice} onChange={(monthlyPrice) => patch({ monthlyPrice, yearlyPrice: yearlyFor(form.monthlyPrice, monthlyPrice, form.yearlyPrice) })} />
                  <PriceField id="plan-yearly" label={`${t('superAdmin.yearlyPrice')} (${currency})`} value={form.yearlyPrice} onChange={(yearlyPrice) => patch({ yearlyPrice })} />
                </div>
              </Card>
              <Card icon={CertificateBadgeIcon} title={t('superAdmin.limitsTitle')} hint={t('superAdmin.limitsHint')}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <LimitFields id="plan" value={form.limits} onChange={(change) => patch({ limits: { ...form.limits, ...change } })} />
                </div>
              </Card>
              <Card icon={SettingsIcon} title={t('subscription.modulesTitle')} hint={t('superAdmin.modulesHint')}>
                <ModulePicker
                  catalogue={catalogue}
                  value={form.modules}
                  onChange={(modules) => patch({ modules })}
                  onAdded={async (code) => {
                    await onAdded()
                    setForm((prev) => ({ ...prev, modules: [...prev.modules, code] }))
                  }}
                />
              </Card>
            </div>
            <div className="flex justify-end gap-3 border-t border-neutral-100 px-6 py-4">
              <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={!valid || busy}>{busy ? t('common.saving') : t('common.save')}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
