import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, FormLabel, TextField } from '@/components/ui'
import { MultiSelect } from '@/components/ui/MultiSelect'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import {
  SetupRecordCard,
  SetupSection,
} from '@/components/auth/cab/setup/CabSetupPrimitives'
import { LOCATION_TYPE_OPTIONS, CAB_ACTIVITY_OPTIONS } from '@/lib/api/cabSetupApi'
import { getCountryOptions, type CountryCode } from '@/lib/countries'
import {
  fetchGovernorateOptions,
  resolveGovernorateMatch,
  type GovernorateOption,
} from '@/lib/governorates'
import { OPERATING_LANGUAGE_OPTIONS } from '@/lib/api/cabOnboardingApi'
import { createLocationRecord, type CabLocationRecord } from '@/lib/cabSetupForm'
import { timeZoneOptions, zoneName, zoneOfCountry } from '@/lib/timeZone'
import { isValidFieldKind } from '@/lib/validators'
import { useIpLocation } from '@/hooks/useIpLocation'
import { SetupHelp, SetupTourStop } from '@/components/auth/cab/setup/SetupHelp'
import type { CabSetupStepProps } from '@/components/auth/cab/setup/types'

/** Country-dependent city picker reused by the head office and each branch. */
function useGovernorates(country: CountryCode | '') {
  const [governorates, setGovernorates] = useState<GovernorateOption[]>([])

  useEffect(() => {
    let cancelled = false
    // Both branches resolve asynchronously so the effect never sets state synchronously.
    const load = country ? fetchGovernorateOptions(country) : Promise.resolve<GovernorateOption[]>([])
    load.then((options) => {
      if (!cancelled) setGovernorates(options)
    })
    return () => {
      cancelled = true
    }
  }, [country])

  return governorates
}

function LocationRow({
  index,
  location,
  countries,
  onChange,
  onRemove,
  duplicate,
}: {
  index: number
  location: CabLocationRecord
  duplicate: boolean
  countries: { value: string; label: string }[]
  onChange: (fields: Partial<CabLocationRecord>) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const governorates = useGovernorates(location.country)

  const typeOptions = useMemo(
    () => LOCATION_TYPE_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t]
  )
  const activityOptions = useMemo(
    () => CAB_ACTIVITY_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t]
  )

  return (
    <SetupRecordCard
      title={t('cab.setup.locations.branchTitle', { index: index + 1 })}
      onRemove={onRemove}
      removeLabel={t('common.delete')}
    >
      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
        <TextField
          id={`cab-setup-location-name-${location.id}`}
          label={t('cab.setup.locations.locationName')}
          labelExtra={<SetupHelp field="locations.locationName" />}
          required
          type="text"
          value={location.name}
          placeholder={t('cab.setup.locations.locationNamePlaceholder')}
          valueKind="text"
          onChange={(event) => onChange({ name: event.target.value })}
        />
        <SearchableSelect
          id={`cab-setup-location-type-${location.id}`}
          label={t('cab.setup.locations.locationType')}
          labelExtra={<SetupHelp field="locations.locationType" />}
          required
          value={location.type}
          onChange={(type) => onChange({ type })}
          options={typeOptions}
          placeholder={t('cab.setup.locations.locationTypePlaceholder')}
          searchPlaceholder={t('common.search')}
        />
      </div>

      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
        <SearchableSelect
          id={`cab-setup-location-country-${location.id}`}
          label={t('cab.setup.locations.country')}
          labelExtra={<SetupHelp field="locations.country" />}
          value={location.country}
          onChange={(country) => onChange({ country: country as CountryCode, city: '' })}
          options={countries}
          placeholder={t('register.countryPlaceholder')}
          searchPlaceholder={t('common.search')}
        />
        <SearchableSelect
          id={`cab-setup-location-city-${location.id}`}
          label={t('cab.setup.locations.city')}
          labelExtra={<SetupHelp field="locations.city" />}
          value={location.city}
          onChange={(city) => onChange({ city })}
          options={governorates.map((governorate) => ({ value: governorate.id, label: governorate.name }))}
          placeholder={location.country ? t('register.governoratePlaceholder') : t('register.selectCountryFirst')}
          searchPlaceholder={t('common.search')}
        />
      </div>

      <TextField
        id={`cab-setup-location-address-${location.id}`}
        label={t('cab.setup.locations.address')}
        labelExtra={<SetupHelp field="locations.address" />}
        required
        type="text"
        value={location.address}
        placeholder={t('cab.setup.locations.addressPlaceholder')}
        valueKind="mixed"
        onChange={(event) => onChange({ address: event.target.value })}
        error={duplicate ? t('validation.duplicateLocation') : undefined}
      />

      <div className="space-y-2">
        <FormLabel labelExtra={<SetupHelp field="locations.locationActivities" />}>{t('cab.setup.locations.locationActivities')}</FormLabel>
        <MultiSelect
          tags={location.activities}
          options={activityOptions}
          onChange={(activities) => onChange({ activities })}
          layout="stacked"
          searchable
          placeholder={t('cab.setup.locations.locationActivitiesPlaceholder')}
          searchPlaceholder={t('common.search')}
        />
      </div>
    </SetupRecordCard>
  )
}

export function CabLocationsStep({ form, onPatch, onPatchSetup }: CabSetupStepProps) {
  const { t, i18n } = useTranslation()
  const countries = useMemo(
    () =>
      getCountryOptions(i18n.language).map((country) => ({
        value: country.code,
        label: `${country.flag} ${country.name}`,
      })),
    [i18n.language]
  )
  const governorates = useGovernorates(form.country)
  const ipLocation = useIpLocation()
  // Mirrors isLocationsStepComplete: the same name + address may not repeat
  const duplicateLocationIds = new Set<string>()
  const seenLocations = new Set<string>()
  for (const location of form.cabSetup.locations) {
    if (!location.name.trim() || !location.address.trim()) continue
    const key = `${location.name.trim().toLowerCase()}|${location.address.trim().toLowerCase()}`
    if (seenLocations.has(key)) duplicateLocationIds.add(location.id)
    seenLocations.add(key)
  }

  // Pre-fill the head office country from the visitor's IP once it resolves,
  // but only if the user hasn't already picked one.
  useEffect(() => {
    if (!ipLocation || form.country) return
    const detected = ipLocation.countryCode as CountryCode
    if (!countries.some((country) => country.value === detected)) return
    onPatch({ country: detected })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ipLocation, countries])

  // Normalize a saved city name (e.g. "Riyadh") to its option id ("01"), or
  // pre-fill from IP geolocation when no city has been chosen yet.
  useEffect(() => {
    if (!form.country || governorates.length === 0) return
    let cancelled = false

    if (form.city) {
      if (!governorates.some((g) => g.id === form.city)) {
        resolveGovernorateMatch(form.country, form.city, governorates).then((matchedId) => {
          if (!cancelled && matchedId && matchedId !== form.city) {
            onPatch({ city: matchedId })
          }
        })
      }
      return () => {
        cancelled = true
      }
    }

    const candidateCity =
      ipLocation?.countryCode === form.country && ipLocation.city ? ipLocation.city : null
    if (!candidateCity) return

    resolveGovernorateMatch(form.country, candidateCity, governorates).then((matchedId) => {
      if (!cancelled && matchedId) {
        onPatch({ city: matchedId })
      }
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ipLocation, governorates, form.country, form.city])

  // Propose the country's time zone while none is chosen; a chosen one stays.
  const timeZone = zoneName(form.cabSetup.timeZone)
  const timeZones = useMemo(() => timeZoneOptions(form.country, timeZone), [form.country, timeZone])
  useEffect(() => {
    const proposed = form.country && !timeZone ? zoneOfCountry(form.country) : ''
    if (proposed) onPatchSetup({ timeZone: proposed })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.country, timeZone])

  const updateLocation = (id: string, fields: Partial<CabLocationRecord>) => {
    onPatchSetup({
      locations: form.cabSetup.locations.map((location) =>
        location.id === id ? { ...location, ...fields } : location
      ),
    })
  }

  return (
    <div className="w-full space-y-6">

      <SetupTourStop id="office">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <SearchableSelect
            id="cab-setup-country"
            label={t('cab.setup.locations.headOfficeCountry')}
            labelExtra={<SetupHelp field="locations.headOfficeCountry" />}
            required
            value={form.country}
            onChange={(country) => {
              onPatch({ country: country as CountryCode, city: '' })
              if (country !== form.country) onPatchSetup({ timeZone: zoneOfCountry(country) })
            }}
            options={countries}
            placeholder={t('register.countryPlaceholder')}
            searchPlaceholder={t('common.search')}
          />
          <SearchableSelect
            id="cab-setup-city"
            label={t('cab.setup.locations.city')}
            labelExtra={<SetupHelp field="locations.city" />}
            required
            value={form.city}
            onChange={(city) => onPatch({ city })}
            options={governorates.map((governorate) => ({ value: governorate.id, label: governorate.name }))}
            placeholder={form.country ? t('register.governoratePlaceholder') : t('register.selectCountryFirst')}
            searchPlaceholder={t('common.search')}
          />
        </div>
      </SetupTourStop>

      <TextField
        id="cab-setup-address"
        label={t('cab.setup.locations.mainOfficeAddress')}
        labelExtra={<SetupHelp field="locations.mainOfficeAddress" />}
        required
        type="text"
        value={form.address}
        placeholder={t('cab.setup.locations.addressPlaceholder')}
        valueKind="mixed"
        onChange={(event) => onPatch({ address: event.target.value })}
        error={
          form.address && !isValidFieldKind(form.address, 'mixed')
            ? t('validation.mixedOnly')
            : undefined
        }
      />

      <SetupTourStop id="time">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <SearchableSelect
            id="cab-setup-timezone"
            label={t('cab.setup.locations.timeZone')}
            labelExtra={<SetupHelp field="locations.timeZone" />}
            required
            value={timeZone}
            onChange={(zone) => onPatchSetup({ timeZone: zone })}
            options={timeZones}
            placeholder={t('cab.setup.locations.timeZonePlaceholder')}
            searchPlaceholder={t('common.search')}
          />

          <div id="cab-setup-languages" className="space-y-2">
            <FormLabel required labelExtra={<SetupHelp field="locations.languages" />}>{t('cab.setup.locations.languages')}</FormLabel>
            <MultiSelect
              tags={form.languages}
              options={OPERATING_LANGUAGE_OPTIONS}
              onChange={(languages) => onPatch({ languages })}
              searchable
              placeholder={t('cab.setup.locations.languagesPlaceholder')}
              searchPlaceholder={t('common.search')}
            />
          </div>
        </div>
      </SetupTourStop>

      <SetupSection>
        <SetupTourStop id="branches">
          <div className="flex items-center gap-1.5">
            <label className="flex cursor-pointer items-center gap-3">
              <Checkbox
                checked={form.cabSetup.hasAdditionalLocations}
                onChange={() => {
                  const next = !form.cabSetup.hasAdditionalLocations
                  onPatchSetup({
                    hasAdditionalLocations: next,
                    // Opening the drawer with nothing in it starts one blank branch.
                    locations: next && form.cabSetup.locations.length === 0
                      ? [createLocationRecord()]
                      : form.cabSetup.locations,
                  })
                }}
                aria-label={t('cab.setup.locations.hasAdditional')}
              />
              <span className="text-[13px] text-[var(--cab-ink)]">
                {t('cab.setup.locations.hasAdditional')}
              </span>
            </label>
            <SetupHelp field="locations.hasAdditional" />
          </div>
        </SetupTourStop>

        {form.cabSetup.hasAdditionalLocations && (
          <div className="mt-4 space-y-4">
            {form.cabSetup.locations.map((location, index) => (
              <LocationRow
                key={location.id}
                index={index}
                duplicate={duplicateLocationIds.has(location.id)}
                location={location}
                countries={countries}
                onChange={(fields) => updateLocation(location.id, fields)}
                onRemove={() =>
                  onPatchSetup({
                    locations: form.cabSetup.locations.filter((item) => item.id !== location.id),
                  })
                }
              />
            ))}

            <button
              type="button"
              onClick={() =>
                onPatchSetup({ locations: [...form.cabSetup.locations, createLocationRecord()] })
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-primary/50 bg-white px-4 text-[13.5px] font-semibold leading-none text-primary transition-colors hover:border-primary hover:bg-primary-subtle"
            >
              {t('cab.setup.locations.addLocation')}
            </button>
          </div>
        )}
      </SetupSection>
    </div>
  )
}
