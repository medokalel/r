/** Super Admin: create, edit, switch off and delete plans, and choose what each one includes. */
import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { LimitSelect, ModulePicker, PriceField } from '@/components/subscription/PlanFields'
import { PricingForm } from '@/components/subscription/PricingForm'
import { Card, PlanSummary } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { TextField, Textarea } from '@/components/ui/TextField'
import { useDirection } from '@/context/DirectionContext'
import { deletePlan, getPricing, listPlans, savePlan, type AdminPlan, type Pricing } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import type { CatalogueModule } from '@/lib/subscription/access'
import { isPrice, toPrice, yearlyFor } from '@/lib/subscription/format'
import { toast } from '@/lib/toast'

export function SuperAdminPlansPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<{ plans: AdminPlan[]; catalogue: CatalogueModule[]; pricing: Pricing } | null>(null)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState<AdminPlan | 'new' | null>(null)
  const [deleting, setDeleting] = useState<AdminPlan | null>(null)

  const load = () =>
    Promise.all([listPlans(), getPricing()]).then(
      ([result, pricing]) => {
        setData({ ...result, pricing })
        setFailed(false)
      },
      () => setFailed(true),
    )
  useEffect(() => {
    void load()
  }, [])
  const act = (work: Promise<unknown>, done: string) =>
    work.then(() => toast.success(t(done)), (error) => toast.error(getUserErrorMessage(error, t))).then(load)

  return (
    <SuperAdminShell title={t('superAdmin.plans')}>
      <Button className="self-end" onClick={() => setEditing('new')} disabled={!data}>{t('superAdmin.newPlan')}</Button>
      {failed && <ErrorState onRetry={() => void load()} />}
      {!data && !failed && <Card>{t('common.loading')}</Card>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.plans.map((plan) => (
          <Card key={plan.id} className="flex flex-col">
            <div className="mb-3 flex items-center justify-between gap-2 text-[12px] text-neutral-500">
              <StatusBadge tone={plan.isActive ? 'success' : 'neutral'}>{t(plan.isActive ? 'superAdmin.active' : 'superAdmin.hidden')}</StatusBadge>
              {t('superAdmin.used', { count: plan.subscriptions })}
            </div>
            <PlanSummary plan={plan} currency={data.pricing.currency} catalogue={data.catalogue} />
            <div className="mt-auto flex flex-wrap gap-2 pt-5">
              <Button size="sm" onClick={() => setEditing(plan)}>{t('common.edit')}</Button>
              <Button size="sm" variant="secondary" onClick={() => void act(savePlan(plan.id, { isActive: !plan.isActive }), 'superAdmin.planSaved')}>
                {t(plan.isActive ? 'superAdmin.deactivate' : 'superAdmin.activate')}
              </Button>
              {plan.subscriptions === 0 && <Button size="sm" variant="secondary" onClick={() => setDeleting(plan)}>{t('common.delete')}</Button>}
            </div>
          </Card>
        ))}
      </div>
      {data && <PricingForm pricing={data.pricing} catalogue={data.catalogue} onSaved={() => void load()} />}
      {editing && data && (
        <PlanDialog
          plan={editing === 'new' ? null : editing}
          currency={data.pricing.currency}
          catalogue={data.catalogue}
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

function PlanDialog({ plan, currency, catalogue, onClose, onSaved }: { plan: AdminPlan | null; currency: string; catalogue: CatalogueModule[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const [form, setForm] = useState({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    monthlyPrice: plan?.monthlyPrice ?? '',
    yearlyPrice: plan?.yearlyPrice ?? '',
    teamLimit: plan?.teamLimit ?? null,
    certificateLimit: plan?.certificateLimit ?? null,
    isActive: plan?.isActive ?? true,
    modules: plan?.modules ?? [],
  })
  const [busy, setBusy] = useState(false)
  const patch = (fields: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...fields }))
  const valid = form.name.trim() && isPrice(form.monthlyPrice) && isPrice(form.yearlyPrice)

  const save = async () => {
    setBusy(true)
    try {
      await savePlan(plan?.id ?? null, {
        ...form,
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
        <Dialog.Content dir={dir} aria-describedby={undefined} className="fixed start-1/2 top-1/2 z-40 w-[min(820px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-md)] bg-white focus:outline-none rtl:translate-x-1/2">
          <form
            className="flex max-h-[90vh] flex-col max-sm:h-full max-sm:max-h-none"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid && !busy) void save()
            }}
          >
            <div className="flex flex-col gap-4 overflow-y-auto p-6 max-sm:flex-1">
              <Dialog.Title className="text-[20px] font-semibold text-neutral-900">{plan ? t('superAdmin.editPlan', { plan: plan.name }) : t('superAdmin.newPlan')}</Dialog.Title>
              {plan && plan.subscriptions > 0 && <p className="text-body-3 text-neutral-600">{t('superAdmin.editNote')}</p>}
              <TextField id="plan-name" label={t('superAdmin.name')} required maxLength={200} value={form.name} onChange={(event) => patch({ name: event.target.value })} />
              <Textarea aria-label={t('superAdmin.description')} placeholder={t('superAdmin.description')} rows={2} maxLength={2000} value={form.description} onChange={(event) => patch({ description: event.target.value })} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <PriceField id="plan-monthly" label={`${t('superAdmin.monthlyPrice')} (${currency})`} value={form.monthlyPrice} onChange={(monthlyPrice) => patch({ monthlyPrice, yearlyPrice: yearlyFor(form.monthlyPrice, monthlyPrice, form.yearlyPrice) })} />
                <PriceField id="plan-yearly" label={`${t('superAdmin.yearlyPrice')} (${currency})`} value={form.yearlyPrice} onChange={(yearlyPrice) => patch({ yearlyPrice })} />
                <p className="text-body-3 text-neutral-500 sm:col-span-2">{t('superAdmin.emptyPriceHint')}</p>
                <LimitSelect id="plan-teamLimit" label={t('superAdmin.teamLimit')} value={form.teamLimit} onChange={(teamLimit) => patch({ teamLimit })} />
                <LimitSelect id="plan-certificateLimit" label={t('superAdmin.certificateLimit')} value={form.certificateLimit} onChange={(certificateLimit) => patch({ certificateLimit })} />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-body-3 text-neutral-800">
                <Checkbox aria-label={t('superAdmin.offered')} checked={form.isActive} onChange={() => patch({ isActive: !form.isActive })} />
                <span>
                  {t('superAdmin.offered')}
                  <span className="block text-neutral-500">{t('superAdmin.offeredHint')}</span>
                </span>
              </label>
              <ModulePicker catalogue={catalogue} value={form.modules} onChange={(modules) => patch({ modules })} />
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
