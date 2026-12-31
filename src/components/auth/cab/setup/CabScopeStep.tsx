import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScopeCodesField } from '@/components/auth/cab/setup/ScopeCodesField'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { fetchGovernorateOptions, type GovernorateOption } from '@/lib/governorates'
import {
  SetupFileInput,
  SetupRecordCard,
  SetupSection,
} from '@/components/auth/cab/setup/CabSetupPrimitives'
import { getSchemeOptions } from '@/lib/api/cabSetupApi'
import { createScopeRecord, ensureScopeRecords, type CabScopeRecord } from '@/lib/cabSetupForm'
import { SetupHelp, SetupTourStop } from '@/components/auth/cab/setup/SetupHelp'
import type { CabSetupStepProps } from '@/components/auth/cab/setup/types'

const HEAD_OFFICE_ID = 'HEAD_OFFICE'

export function CabScopeStep({ form, onPatchSetup }: CabSetupStepProps) {
  const { t } = useTranslation()
  const { scopes, schemes, accreditationRecords, locations } = form.cabSetup

  /** Only schemes the CAB actually selected on the previous screen. */
  const schemeOptions = useMemo(() => {
    const all = getSchemeOptions(form.cabSetup.activities)
    const selected = all.filter((scheme) => schemes.includes(scheme.value))
    const custom = form.cabSetup.customSchemes
      .filter((scheme) => scheme.name.trim())
      .map((scheme) => ({ value: scheme.id, label: scheme.name }))
    return [...selected, ...custom]
  }, [form.cabSetup.activities, form.cabSetup.customSchemes, schemes])

  /** Active or applicant accreditation records are valid scope anchors. */
  const recordOptions = useMemo(
    () =>
      accreditationRecords
        .filter((record) => record.body)
        .map((record, index) => ({
          value: record.id,
          label: record.number.trim()
            ? `${record.body} / ${record.number}`
            : t('cab.setup.accreditationRecords.recordTab', { index: index + 1 }),
        })),
    [accreditationRecords, t]
  )

  // The head-office city is stored as a governorate id, so resolve its display name.
  const [governorates, setGovernorates] = useState<GovernorateOption[]>([])

  useEffect(() => {
    let cancelled = false
    // Both branches resolve asynchronously so the effect never sets state synchronously.
    const load = form.country
      ? fetchGovernorateOptions(form.country)
      : Promise.resolve<GovernorateOption[]>([])
    load.then((options) => {
      if (!cancelled) setGovernorates(options)
    })
    return () => {
      cancelled = true
    }
  }, [form.country])

  const locationOptions = useMemo(() => {
    const cityName = governorates.find((governorate) => governorate.id === form.city)?.name ?? ''
    const head = {
      value: HEAD_OFFICE_ID,
      label: cityName
        ? t('cab.setup.scope.headOfficeWithCity', { city: cityName })
        : t('cab.setup.scope.headOffice'),
    }
    const branches = locations
      .filter((location) => location.name.trim())
      .map((location) => ({ value: location.id, label: location.name }))
    return [head, ...branches]
  }, [form.city, governorates, locations, t])

  const updateScope = (id: string, fields: Partial<CabScopeRecord>) => {
    onPatchSetup({
      scopes: scopes.map((scope) => (scope.id === id ? { ...scope, ...fields } : scope)),
    })
  }

  // Open with a scope card ready — same pattern as accreditation records.
  useEffect(() => {
    if (scopes.length > 0) return
    onPatchSetup({ scopes: ensureScopeRecords(1, []) })
  }, [scopes.length, onPatchSetup])

  return (
    <div className="w-full space-y-6">

      <div className="space-y-4">
        {scopes.map((scope, index) => (
          <SetupRecordCard
            key={scope.id}
            title={t('cab.setup.scope.scopeTitle', { index: index + 1 })}
            removeLabel={t('common.delete')}
            onRemove={
              scopes.length > 1
                ? () => onPatchSetup({ scopes: scopes.filter((item) => item.id !== scope.id) })
                : undefined
            }
          >
            <SetupTourStop id={index === 0 ? 'link' : ''}>
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                <SearchableSelect
                  id={`cab-setup-scope-scheme-${scope.id}`}
                  label={t('cab.setup.scope.scheme')}
                  labelExtra={<SetupHelp field="scope.scheme" />}
                  required
                  value={scope.scheme}
                  onChange={(scheme) => {
                    // every scheme has its own code list
                    if (scheme !== scope.scheme) updateScope(scope.id, { scheme, codes: [] })
                  }}
                  options={schemeOptions}
                  placeholder={t('cab.setup.scope.schemePlaceholder')}
                  searchPlaceholder={t('common.search')}
                />
                <SearchableSelect
                  id={`cab-setup-scope-record-${scope.id}`}
                  label={t('cab.setup.scope.accreditationRecord')}
                  labelExtra={<SetupHelp field="scope.accreditationRecord" />}
                  value={scope.accreditationRecordId}
                  onChange={(accreditationRecordId) => updateScope(scope.id, { accreditationRecordId })}
                  options={recordOptions}
                  placeholder={
                    recordOptions.length > 0
                      ? t('cab.setup.scope.accreditationRecordPlaceholder')
                      : t('cab.setup.scope.noAccreditationRecords')
                  }
                  searchPlaceholder={t('common.search')}
                />
              </div>
            </SetupTourStop>

            <SearchableSelect
              id={`cab-setup-scope-location-${scope.id}`}
              label={t('cab.setup.scope.location')}
              labelExtra={<SetupHelp field="scope.location" />}
              required
              value={scope.locationId}
              onChange={(locationId) => updateScope(scope.id, { locationId })}
              options={locationOptions}
              placeholder={t('cab.setup.scope.locationPlaceholder')}
              searchPlaceholder={t('common.search')}
            />

            {scope.scheme && (
              <ScopeCodesField
                key={scope.scheme}
                id={scope.id}
                schemeName={schemeOptions.find((option) => option.value === scope.scheme)?.label ?? scope.scheme}
                codes={scope.codes}
                onChange={(codes) => updateScope(scope.id, { codes })}
              />
            )}
          </SetupRecordCard>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onPatchSetup({ scopes: [...scopes, createScopeRecord()] })}
        id="cab-setup-add-scope"
        className="inline-flex h-10 w-fit items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-primary/50 bg-[#f8faff] px-4 text-[13.5px] font-semibold leading-none text-primary transition-colors hover:border-primary hover:bg-primary-subtle"
      >
        {t('cab.setup.scope.addScope')}
      </button>

      <SetupTourStop id="upload">
        <SetupSection title={t('cab.setup.scope.uploadTitle')} help={<SetupHelp field="scope.uploadTitle" />}>
          <p className="mb-3 text-[12px] text-[var(--cab-muted)]">{t('cab.setup.scope.uploadHint')}</p>
          <SetupFileInput
            id="cab-setup-scope-file"
            accept=".pdf,.xlsx,.xls"
            fileName={form.cabSetup.scopeFileName}
            onFileNameChange={(scopeFileName) => onPatchSetup({ scopeFileName })}
            selectLabel={t('register.selectFile')}
            changeLabel={t('common.changeFile')}
            removeLabel={t('common.delete')}
          />
        </SetupSection>
      </SetupTourStop>
    </div>
  )
}
