import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from 'libphonenumber-js'

export type { CountryCode }

export interface CountryOption {
  code: CountryCode
  dial: string
  flag: string
  name: string
}

export function countryFlag(code: string): string {
  return code
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
}

export function countryName(code: string, locale: string = 'en'): string {
  try {
    const regionNames = new Intl.DisplayNames([locale], { type: 'region' })
    return regionNames.of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

export const getCountryName = countryName

/** A country given as an ISO code or an English name (the CAB data holds both), shown in `locale`. */
export function localizedCountry(value: string, locale: string = 'en'): string {
  if (/^[A-Za-z]{2}$/.test(value)) return countryName(value, locale)
  const en = new Intl.DisplayNames(['en'], { type: 'region' })
  const code = getCountries().find((c) => en.of(c)?.toLowerCase() === value.trim().toLowerCase())
  return code ? countryName(code, locale) : value
}

export function getCountryOptions(locale: string): CountryOption[] {
  const regionNames = new Intl.DisplayNames([locale], { type: 'region' })

  return getCountries()
    .map((code) => ({
      code,
      dial: `+${getCountryCallingCode(code)}`,
      flag: countryFlag(code),
      name: regionNames.of(code) ?? code,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
}

export const DEFAULT_COUNTRY_CODE: CountryCode = 'EG'
