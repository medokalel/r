import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, FormLabel, TextField } from '@/components/ui'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import {
  SetupChipGroup,
  SetupFileInput,
  SetupRecordCard,
  SetupSection,
} from '@/components/auth/cab/setup/CabSetupPrimitives'
import {
  SERVICE_MARKET_OPTIONS,
  SERVICE_OPTIONS,
  getSchemeOptions,
} from '@/lib/api/cabSetupApi'
import { createCustomScheme, type CabCustomScheme } from '@/lib/cabSetupForm'
import { SetupHelp, SetupTourStop } from '@/components/auth/cab/setup/SetupHelp'
import type { CabSetupStepProps } from '@/components/auth/cab/setup/types'

export function CabSchemesServicesStep({ form, onPatchSetup }: CabSetupStepProps) {
  const { t } = useTranslation()
  const { schemes, services, customSchemes, primaryServiceMarket, schemeOwner } = form.cabSetup

  const schemeOptions = useMemo(
    () => getSchemeOptions(form.cabSetup.activities),
    [form.cabSetup.activities]
  )
  const selectedSchemeCount = useMemo(
    () => schemeOptions.filter((option) => schemes.includes(option.value)).length,
    [schemeOptions, schemes]
  )
  const serviceOptions = useMemo(
    () => SERVICE_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t]
  )
  const marketOptions = useMemo(
    () => {
      const options = SERVICE_MARKET_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) }))
      // keep a saved value that is not in the list (free text from an older save) instead of showing nothing
      return primaryServiceMarket && !options.some((o) => o.value === primaryServiceMarket)
        ? [...options, { value: primaryServiceMarket, label: primaryServiceMarket }]
        : options
    },
    [t, primaryServiceMarket]
  )

  const toggleScheme = (value: string) => {
    onPatchSetup({
      schemes: schemes.includes(value)
        ? schemes.filter((scheme) => scheme !== value)
        : [...schemes, value],
    })
  }

  const toggleService = (value: string) => {
    onPatchSetup({
      services: services.includes(value)
        ? services.filter((service) => service !== value)
        : [...services, value],
    })
  }

  const updateCustomScheme = (id: string, fields: Partial<CabCustomScheme>) => {
    onPatchSetup({
      customSchemes: customSchemes.map((scheme) =>
        scheme.id === id ? { ...scheme, ...fields } : scheme
      ),
    })
  }

  return (
    <div className="w-full space-y-6">

      <SetupTourStop id="list">
        <SetupSection
          title={t('cab.setup.schemes.schemesLabel')}
          help={<SetupHelp field="schemes.schemesLabel" />}
          action={
            <span className="rounded-full bg-white px-3 py-1 text-[12px] font-bold tabular-nums text-[var(--cab-primary)] shadow-[inset_0_0_0_1px_var(--cab-border)]">
              {t('cab.setup.schemes.selectedCount', { count: selectedSchemeCount, total: schemeOptions.length })}
            </span>
          }
        >
          <div id="cab-setup-schemes" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {schemeOptions.map((scheme) => (
              <label
                key={scheme.value}
                className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] border border-neutral-200 px-3 py-2.5 hover:border-neutral-300"
              >
                <Checkbox
                  checked={schemes.includes(scheme.value)}
                  onChange={() => toggleScheme(scheme.value)}
                  aria-label={scheme.label}
                />
                <span className="text-[13px] font-bold text-[var(--cab-ink)]">{scheme.label}</span>
              </label>
            ))}
          </div>
        </SetupSection>
      </SetupTourStop>

      <SetupTourStop id="custom">
        <SetupSection
          title={t('cab.setup.schemes.customSchemesLabel')}
          help={<SetupHelp field="schemes.customSchemesLabel" />}
          action={
            <button
              type="button"
              onClick={() => onPatchSetup({ customSchemes: [...customSchemes, createCustomScheme()] })}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-primary/50 bg-white px-3.5 text-[13px] font-semibold leading-none text-primary transition-colors hover:border-primary hover:bg-primary-subtle"
            >
              {t('cab.setup.schemes.addCustomScheme')}
            </button>
          }
        >
          <p className="mb-3 text-[12px] text-[var(--cab-muted)]">{t('cab.setup.schemes.customSchemesHint')}</p>
          {customSchemes.length === 0 ? (
            <p className="text-[12px] text-[var(--cab-muted)]">{t('cab.setup.schemes.customSchemesEmpty')}</p>
          ) : (
            <div className="space-y-4">
              {customSchemes.map((scheme, index) => (
                <SetupRecordCard
                  key={scheme.id}
                  title={t('cab.setup.schemes.customSchemeTitle', { index: index + 1 })}
                  removeLabel={t('common.delete')}
                  onRemove={() =>
                    onPatchSetup({
                      customSchemes: customSchemes.filter((item) => item.id !== scheme.id),
                    })
                  }
                >
                  <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                    <TextField
                      id={`cab-setup-custom-scheme-name-${scheme.id}`}
                      label={t('cab.setup.schemes.customSchemeName')}
                      labelExtra={<SetupHelp field="schemes.customSchemeName" />}
                      required
                      type="text"
                      value={scheme.name}
                      placeholder={t('cab.setup.schemes.customSchemeNamePlaceholder')}
                      valueKind="text"
                      onChange={(event) => updateCustomScheme(scheme.id, { name: event.target.value })}
                    />
                    <TextField
                      id={`cab-setup-custom-scheme-owner-${scheme.id}`}
                      label={t('cab.setup.schemes.customSchemeOwner')}
                      labelExtra={<SetupHelp field="schemes.customSchemeOwner" />}
                      type="text"
                      value={scheme.owner}
                      placeholder={t('cab.setup.schemes.customSchemeOwnerPlaceholder')}
                      valueKind="text"
                      onChange={(event) => updateCustomScheme(scheme.id, { owner: event.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                    <div className="space-y-2">
                      <FormLabel htmlFor={`cab-setup-custom-scheme-doc-${scheme.id}`} labelExtra={<SetupHelp field="schemes.customSchemeDocument" />}>
                        {t('cab.setup.schemes.customSchemeDocument')}
                      </FormLabel>
                      <SetupFileInput
                        id={`cab-setup-custom-scheme-doc-${scheme.id}`}
                        // a name typed when this was a text field is not a file to open
                        fileName={/^(https?:\/)?\//.test(scheme.normativeDocument) ? scheme.normativeDocument : ''}
                        onFileNameChange={(normativeDocument) => updateCustomScheme(scheme.id, { normativeDocument })}
                        accept=".pdf,.doc,.docx"
                        selectLabel={t('cab.setup.schemes.customSchemeDocumentUpload')}
                        changeLabel={t('common.changeFile')}
                        removeLabel={t('common.delete')}
                      />
                    </div>
                    <TextField
                      id={`cab-setup-custom-scheme-version-${scheme.id}`}
                      label={t('cab.setup.schemes.customSchemeVersion')}
                      labelExtra={<SetupHelp field="schemes.customSchemeVersion" />}
                      type="text"
                      value={scheme.version}
                      placeholder={t('cab.setup.schemes.customSchemeVersionPlaceholder')}
                      valueKind="mixed"
                      onChange={(event) => updateCustomScheme(scheme.id, { version: event.target.value })}
                    />
                  </div>
                </SetupRecordCard>
              ))}
            </div>
          )}
        </SetupSection>
      </SetupTourStop>

      <SetupTourStop id="services">
        <SetupSection title={t('cab.setup.schemes.servicesLabel')} help={<SetupHelp field="schemes.servicesLabel" />}>
          <p className="mb-3 text-[12px] text-[var(--cab-muted)]">{t('cab.setup.schemes.servicesHint')}</p>
          <div id="cab-setup-services">
            <SetupChipGroup options={serviceOptions} selected={services} onToggle={toggleService} />
          </div>
        </SetupSection>
      </SetupTourStop>

      <SetupTourStop id="market">
        <SetupSection title={t('cab.setup.schemes.marketTitle')}>
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <SearchableSelect
            id="cab-setup-service-market"
            label={t('cab.setup.schemes.primaryMarket')}
            labelExtra={<SetupHelp field="schemes.primaryMarket" />}
            required
            value={primaryServiceMarket}
            onChange={(value) => onPatchSetup({ primaryServiceMarket: value })}
            options={marketOptions}
            placeholder={t('cab.setup.schemes.primaryMarketPlaceholder')}
            searchPlaceholder={t('common.search')}
          />

          <div className="space-y-2">
            <FormLabel htmlFor="cab-setup-scheme-owner" labelExtra={<SetupHelp field="schemes.schemeOwner" />}>
              {t('cab.setup.schemes.schemeOwner')}
            </FormLabel>
            <TextField
              id="cab-setup-scheme-owner"
              type="text"
              value={schemeOwner}
              placeholder={t('cab.setup.schemes.schemeOwnerPlaceholder')}
              valueKind="text"
              onChange={(event) => onPatchSetup({ schemeOwner: event.target.value })}
            />
          </div>
        </div>
        </SetupSection>
      </SetupTourStop>
    </div>
  )
}
