import type { CountryCode } from '@/lib/countries'
import { placesOf } from '@/lib/places'

export interface GovernorateOption {
  id: string
  name: string
  isoCode: string
}

function normalizePlaceName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(governorate|region|province|emirate|state|district|municipality|city)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export async function fetchGovernorateOptions(
  countryCode: CountryCode | ''
): Promise<GovernorateOption[]> {
  const { states, cities } = await placesOf(countryCode)

  if (states.length > 0) {
    return states
      .map(([isoCode, name]) => ({ id: isoCode, name, isoCode }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  if (cities.length > 0) {
    const uniqueNames = [...new Set(cities.map(([name]) => name))].sort((a, b) => a.localeCompare(b))
    return uniqueNames.map((name) => ({ id: name, name, isoCode: name }))
  }

  return []
}

export function matchGovernorateOption(
  rawCity: string | null | undefined,
  governorates: GovernorateOption[],
): GovernorateOption | undefined {
  const trimmed = rawCity?.trim()
  if (!trimmed || governorates.length === 0) return undefined

  const lower = trimmed.toLowerCase()
  const exact = governorates.find(
    (g) => g.id.toLowerCase() === lower || g.name.toLowerCase() === lower,
  )
  if (exact) return exact

  const targetNorm = normalizePlaceName(trimmed)
  if (!targetNorm) return undefined

  return (
    governorates.find((g) => normalizePlaceName(g.name) === targetNorm) ??
    governorates.find((g) => {
      const govNorm = normalizePlaceName(g.name)
      return govNorm.length >= 3 && (govNorm.includes(targetNorm) || targetNorm.includes(govNorm))
    })
  )
}

/**
 * Matches a city/district/region string (e.g. from IP geolocation or a saved DB city name)
 * to a GovernorateOption, falling back to the state its country's file gives for the city
 * (so e.g. "Akdeniz" in TR resolves to "Mersin", and "Jeddah" in SA resolves to "Makkah").
 */
export async function resolveGovernorateOption(
  countryCode: CountryCode | '',
  rawCity: string | null | undefined,
  governorates: GovernorateOption[],
): Promise<GovernorateOption | null> {
  const direct = matchGovernorateOption(rawCity, governorates)
  if (direct) return direct

  const trimmed = rawCity?.trim()
  if (!countryCode || !trimmed || governorates.length === 0) return null

  const { cities } = await placesOf(countryCode)
  const targetNorm = normalizePlaceName(trimmed)
  const stateCode = (
    cities.find(([name]) => name.toLowerCase() === trimmed.toLowerCase()) ??
    cities.find(([name]) => normalizePlaceName(name) === targetNorm)
  )?.[1]

  if (stateCode) {
    const byStateCode = governorates.find((g) => g.isoCode.toLowerCase() === stateCode.toLowerCase())
    if (byStateCode) return byStateCode
  }

  return null
}

export async function resolveGovernorateMatch(
  countryCode: CountryCode | '',
  rawCity: string | null | undefined,
  governorates: GovernorateOption[],
): Promise<string | null> {
  const option = await resolveGovernorateOption(countryCode, rawCity, governorates)
  return option?.id ?? null
}

export async function resolveGovernorateName(
  countryCode: CountryCode | '',
  rawCity: string | null | undefined,
  governorates: GovernorateOption[],
): Promise<string | null> {
  const option = await resolveGovernorateOption(countryCode, rawCity, governorates)
  return option?.name ?? null
}

/** The city lists save a governorate by its code ("C" in Egypt is Cairo); a name stays as it is. */
export async function savedCityName(country?: string | null, city?: string | null): Promise<string> {
  return (await placesOf(country ?? '')).states.find(([code]) => code === city)?.[1] ?? city ?? ''
}
