/** Super Admin: create, edit, switch off and delete plans, and choose what each one includes. */
import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { Card, PlanSummary } from '@/components/subscription/SubscriptionParts'
import { SuperAdminShell } from '@/components/subscription/SuperAdminShell'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { SelectField } from '@/components/ui/Select'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { TextField, Textarea } from '@/components/ui/TextField'
import { useDirection } from '@/context/DirectionContext'
import { QUOTATION_CURRENCIES } from '@/lib/api/cabQuotationApi'
import { deletePlan, listPlans, savePlan, type AdminPlan, type BillingPeriod } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toggleModule, type CatalogueModule } from '@/lib/subscription/access'
import { toast } from '@/lib/toast'

export function SuperAdminPlansPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<{ plans: AdminPlan[]; catalogue: CatalogueModule[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState<AdminPlan | 'new' | null>(null)
  const [deleting, setDeleting] = useState<AdminPlan | null>(null)

  const load = () =>
    listPlans().then(
      (result) => {
        setData(result)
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
    <SuperAdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h2 text-neutral-900">{t('superAdmin.plans')}</h1>
        <Button onClick={() => setEditing('new')} disabled={!data}>{t('superAdmin.newPlan')}</Button>
      </div>
      {failed && <ErrorState onRetry={() => void load()} />}
      {!data && !failed && <Card>{t('common.loading')}</Card>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.plans.map((plan) => (
          <Card key={plan.id} className="flex flex-col">
            <div className="mb-3 flex items-center justify-between gap-2 text-[12px] text-neutral-500">
              <StatusBadge tone={plan.isActive ? 'success' : 'neutral'}>{t(plan.isActive ? 'superAdmin.active' : 'superAdmin.hidden')}</StatusBadge>
              {t('superAdmin.used', { count: plan.subscriptions })}
            </div>
            <PlanSummary plan={plan} />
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
      {editing && data && (
        <PlanDialog
          plan={editing === 'new' ? null : editing}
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

const UNLIMITED = 'unlimited'
const LIMITS = [1, 2, 3, 4, 5, 10, 15, 20, 25, 50, 100, 250, 500, 1000]
const limitValue = (n: number | null | undefined) => (n == null ? UNLIMITED : String(n))
const toLimit = (value: string) => (value === UNLIMITED ? null : Number(value))
/** The usual choices, plus the plan's own value when it is not one of them, so editing never changes it by itself. */
const withOwn = <T extends string | number>(choices: readonly T[], own: T | null | undefined) => (own == null || choices.includes(own) ? [...choices] : [...choices, own])

function PlanDialog({ plan, catalogue, onClose, onSaved }: { plan: AdminPlan | null; catalogue: CatalogueModule[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const [form, setForm] = useState({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    price: String(plan?.price ?? ''),
    currency: plan?.currency ?? 'USD',
    billingPeriod: plan?.billingPeriod ?? ('MONTHLY' as BillingPeriod),
    teamLimit: limitValue(plan?.teamLimit),
    certificateLimit: limitValue(plan?.certificateLimit),
    isActive: plan?.isActive ?? true,
    modules: plan?.modules ?? [],
  })
  const [busy, setBusy] = useState(false)
  const patch = (fields: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...fields }))
  const priceOk = /^\d{1,9}(\.\d{1,2})?$/.test(form.price.trim())
  const valid = form.name.trim() && priceOk
  const limitOptions = (own: number | null | undefined) => [
    { value: UNLIMITED, label: t('subscription.unlimited') },
    ...withOwn(LIMITS, own).sort((a, b) => a - b).map(String),
  ]

  const save = async () => {
    setBusy(true)
    try {
      await savePlan(plan?.id ?? null, {
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
        price: Number(form.price),
        teamLimit: toLimit(form.teamLimit),
        certificateLimit: toLimit(form.certificateLimit),
      })
      toast.success(t('superAdmin.planSaved'))
      onSaved()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setBusy(false)
    }
  }
  const box = (code: string) => (
    <label key={code} className="flex cursor-pointer items-center gap-2 py-1 text-body-3 text-neutral-800">
      <Checkbox aria-label={t(`subscription.modules.${code}`)} checked={form.modules.includes(code)} onChange={() => patch({ modules: toggleModule(catalogue, form.modules, code) })} />
      {t(`subscription.modules.${code}`)}
    </label>
  )

  return (
    <Dialog.Root open onOpenChange={(next) => !next && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content dir={dir} aria-describedby={undefined} className="fixed start-1/2 top-1/2 z-40 w-[min(820px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-md)] bg-white focus:outline-none rtl:translate-x-1/2">
          <form
            className="flex max-h-[90vh] flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid && !busy) void save()
            }}
          >
            <div className="flex flex-col gap-4 overflow-y-auto p-6">
              <Dialog.Title className="text-[20px] font-semibold text-neutral-900">{plan ? t('superAdmin.editPlan', { plan: plan.name }) : t('superAdmin.newPlan')}</Dialog.Title>
              {plan && plan.subscriptions > 0 && <p className="text-body-3 text-neutral-600">{t('superAdmin.editNote')}</p>}
              <TextField id="plan-name" label={t('superAdmin.name')} required maxLength={200} value={form.name} onChange={(event) => patch({ name: event.target.value })} />
              <Textarea aria-label={t('superAdmin.description')} placeholder={t('superAdmin.description')} rows={2} maxLength={2000} value={form.description} onChange={(event) => patch({ description: event.target.value })} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <TextField id="plan-price" label={t('subscription.price')} required inputMode="decimal" value={form.price} error={form.price && !priceOk ? t('superAdmin.badNumber') : undefined} onChange={(event) => patch({ price: event.target.value })} />
                <SelectField id="plan-currency" label={t('superAdmin.currency')} required value={form.currency} onChange={(currency) => patch({ currency })} options={withOwn<string>(QUOTATION_CURRENCIES, plan?.currency)} />
                <SelectField
                  id="plan-period"
                  label={t('superAdmin.billingPeriod')}
                  required
                  value={form.billingPeriod}
                  onChange={(value) => patch({ billingPeriod: value as BillingPeriod })}
                  options={(['MONTHLY', 'YEARLY'] as const).map((value) => ({ value, label: t(`superAdmin.period.${value}`) }))}
                />
                <SelectField id="plan-teamLimit" label={t('superAdmin.teamLimit')} value={form.teamLimit} onChange={(teamLimit) => patch({ teamLimit })} options={limitOptions(plan?.teamLimit)} />
                <SelectField id="plan-certificateLimit" label={t('superAdmin.certificateLimit')} value={form.certificateLimit} onChange={(certificateLimit) => patch({ certificateLimit })} options={limitOptions(plan?.certificateLimit)} />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-body-3 text-neutral-800">
                <Checkbox aria-label={t('superAdmin.offered')} checked={form.isActive} onChange={() => patch({ isActive: !form.isActive })} />
                <span>
                  {t('superAdmin.offered')}
                  <span className="block text-neutral-500">{t('superAdmin.offeredHint')}</span>
                </span>
              </label>
              <fieldset>
                <legend className="mb-1 text-body-2-semibold text-neutral-900">{t('subscription.modulesTitle')}</legend>
                <p className="mb-3 text-body-3 text-neutral-500">{t('superAdmin.modulesHint')}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {catalogue.map((module) => (
                    <div key={module.code} className="rounded-[var(--radius-sm)] border border-neutral-100 px-3 py-2">
                      {box(module.code)}
                      {module.features.length > 0 && <div className="ps-7">{module.features.map(box)}</div>}
                    </div>
                  ))}
                </div>
              </fieldset>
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
