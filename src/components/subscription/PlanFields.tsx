/** Fields the Super Admin's plan forms share: a limit, a price and the module list. */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/Checkbox'
import { SelectField } from '@/components/ui/Select'
import { TextField } from '@/components/ui/TextField'
import { toggleModule, type CatalogueModule } from '@/lib/subscription/access'
import { isPrice } from '@/lib/subscription/format'

const UNLIMITED = 'unlimited'
const LIMITS = [1, 2, 3, 4, 5, 10, 15, 20, 25, 50, 100, 250, 500, 1000]

/** The usual choices, plus the saved value when it is not one of them, so editing never changes it by itself. */
export function LimitSelect({ id, label, value, onChange, required }: { id: string; label: string; value: number | null; onChange: (value: number | null) => void; required?: boolean }) {
  const { t } = useTranslation()
  const [saved] = useState(value)
  const choices = [...new Set([...LIMITS, ...(saved === null ? [] : [saved])])].sort((a, b) => a - b).map(String)
  return (
    <SelectField
      id={id}
      label={label}
      required={required}
      value={value === null ? UNLIMITED : String(value)}
      onChange={(next) => onChange(next === UNLIMITED ? null : Number(next))}
      options={required ? choices : [{ value: UNLIMITED, label: t('subscription.unlimited') }, ...choices]}
    />
  )
}

/** An amount that may stay empty, which means "not sold". */
export function PriceField({ id, label, value, onChange, ...rest }: { id: string; label?: string; value: string; onChange: (value: string) => void; 'aria-label'?: string; disabled?: boolean }) {
  const { t } = useTranslation()
  return <TextField id={id} label={label} inputMode="decimal" placeholder={t('superAdmin.notSold')} value={value} error={isPrice(value) ? undefined : t('superAdmin.badNumber')} onChange={(event) => onChange(event.target.value)} {...rest} />
}

export function ModulePicker({ catalogue, value, onChange }: { catalogue: CatalogueModule[]; value: string[]; onChange: (codes: string[]) => void }) {
  const { t } = useTranslation()
  const box = (code: string) => (
    <label key={code} className="flex cursor-pointer items-center gap-2 py-1 text-body-3 text-neutral-800">
      <Checkbox aria-label={t(`subscription.modules.${code}`)} checked={value.includes(code)} onChange={() => onChange(toggleModule(catalogue, value, code))} />
      {t(`subscription.modules.${code}`)}
    </label>
  )
  return (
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
  )
}
