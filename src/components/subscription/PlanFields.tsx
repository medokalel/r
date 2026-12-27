/** Fields the Super Admin's plan forms share: the limits, a price, the module list and "add module". */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AddCircleIcon, AppIcon } from '@/components/icons'
import { GroupName, ModuleName } from '@/components/subscription/SubscriptionParts'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { SelectField } from '@/components/ui/Select'
import { TextField } from '@/components/ui/TextField'
import { createModule, type Limits } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { allModules, groupModules, toggleModule, type CatalogueModule } from '@/lib/subscription/access'
import { isPrice } from '@/lib/subscription/format'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const UNLIMITED = 'unlimited'
const CHOICES: Record<keyof Limits, number[]> = {
  teamLimit: [1, 2, 3, 4, 5, 10, 15, 20, 25, 50, 100, 250, 500, 1000],
  certificateLimit: [1, 2, 3, 4, 5, 10, 15, 20, 25, 50, 100, 250, 500, 1000, 2500, 5000],
  iafApiCalls: [0, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
  supportHours: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 30, 40, 60, 80],
}

/** The usual choices, plus the saved value when it is not one of them, so editing never changes it by itself. */
function LimitSelect({ id, limit, value, onChange }: { id: string; limit: keyof Limits; value: number | null; onChange: (value: number | null) => void }) {
  const { t } = useTranslation()
  const [saved] = useState(value)
  const choices = [...new Set([...CHOICES[limit], ...(saved === null ? [] : [saved])])].sort((a, b) => a - b)
  const monthly = limit === 'iafApiCalls' || limit === 'supportHours'
  return (
    <SelectField
      id={`${id}-${limit}`}
      label={t(`superAdmin.${limit}`)}
      value={value === null ? UNLIMITED : String(value)}
      onChange={(next) => onChange(next === UNLIMITED ? null : Number(next))}
      options={[{ value: UNLIMITED, label: t('subscription.unlimited') }, ...choices.map((n) => ({ value: String(n), label: n === 0 && monthly ? t('subscription.none') : String(n) }))]}
    />
  )
}

/** One dropdown for every limit in `value`: four for a plan, three for the custom plan rules. */
export function LimitFields<T extends Partial<Limits>>({ id, value, onChange }: { id: string; value: T; onChange: (change: Partial<Limits>) => void }) {
  return (Object.keys(CHOICES) as (keyof Limits)[])
    .filter((limit) => limit in value)
    .map((limit) => <LimitSelect key={limit} id={id} limit={limit} value={value[limit] ?? null} onChange={(next) => onChange({ [limit]: next })} />)
}

/** An amount that may stay empty, which means "not sold". */
export function PriceField({ id, label, value, onChange, ...rest }: { id: string; label?: string; value: string; onChange: (value: string) => void; 'aria-label'?: string; disabled?: boolean }) {
  const { t } = useTranslation()
  return <TextField id={id} label={label} inputMode="decimal" placeholder={t('superAdmin.notSold')} value={value} error={isPrice(value) ? undefined : t('superAdmin.badNumber')} onChange={(event) => onChange(event.target.value)} {...rest} />
}

/** Adds a module that is not on the website yet. `onAdded` reloads the list it is shown in. */
export function AddModule({ onAdded }: { onAdded: (code: string) => Promise<unknown> }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      await onAdded((await createModule(name.trim())).code)
      setName('')
      toast.success(t('superAdmin.moduleAdded'))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-dashed border-[#c8d3f3] bg-[#f8faff] p-4 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <p className="text-body-3-medium text-neutral-900">{t('superAdmin.addModuleTitle')}</p>
        <p className="text-[12px] text-neutral-500">{t('superAdmin.addModuleHint')}</p>
      </div>
      <div className="flex w-full shrink-0 gap-2 md:w-[380px]">
        <div className="min-w-0 flex-1">
          <TextField
            aria-label={t('superAdmin.moduleName')}
            placeholder={t('superAdmin.moduleName')}
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault() // it is inside a larger form
              void add()
            }}
          />
        </div>
        <Button type="button" variant="secondary" disabled={!name.trim() || busy} onClick={() => void add()} icon={<AppIcon icon={AddCircleIcon} size={18} />}>{t('superAdmin.addModule')}</Button>
      </div>
    </div>
  )
}

export function ModulePicker({ catalogue, value, onChange, onAdded }: { catalogue: CatalogueModule[]; value: string[]; onChange: (codes: string[]) => void; onAdded: (code: string) => Promise<unknown> }) {
  const { t } = useTranslation()
  const all = allModules(catalogue)
  const box = (code: string, inside?: boolean) => {
    const on = value.includes(code)
    return (
      <label key={code} className={cn('flex cursor-pointer items-center gap-2.5 text-[14px] text-neutral-800', inside ? 'py-1' : 'min-h-[44px] font-medium')}>
        <Checkbox aria-label={t(`subscription.modules.${code}`)} checked={on} onChange={() => onChange(toggleModule(catalogue, value, code))} />
        <ModuleName code={code} />
      </label>
    )
  }
  return (
    <fieldset className="flex flex-col gap-5">
      <legend className="sr-only">{t('subscription.modulesTitle')}</legend>
      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-body-3-medium text-neutral-900">
        <Checkbox aria-label={t('subscription.selectAll')} checked={value.length === all.length} onChange={() => onChange(value.length === all.length ? [] : all)} />
        {t('subscription.selectAll')}
        <span className="rounded-full bg-primary-subtle px-2.5 py-0.5 text-[12px] font-medium text-primary">{t('superAdmin.modulesOn', { n: value.length, total: all.length })}</span>
      </label>
      {groupModules(catalogue).map(({ group, modules }) => (
        <div key={group}>
          <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-primary"><GroupName group={group} /></p>
          <div className="-mb-2.5 gap-2.5 sm:columns-2">
            {modules.map((module) => (
              <div key={module.code} className={cn('mb-2.5 break-inside-avoid rounded-[12px] border px-3 transition-colors', value.includes(module.code) ? 'border-primary/40 bg-[#f8faff]' : 'border-[#ececec] bg-white')}>
                {box(module.code)}
                {module.features.length > 0 && <div className="mb-2 border-t border-[#ececec] ps-7 pt-1.5">{module.features.map((code) => box(code, true))}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
      <AddModule onAdded={onAdded} />
    </fieldset>
  )
}
