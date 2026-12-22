import { useEffect, useState } from 'react'

export interface IpLocation {
  countryCode: string
  city: string | null
  lat: number
  lng: number
}

const FETCH_TIMEOUT_MS = 4000

const TIMEZONE_COUNTRY_FALLBACK: Record<string, { code: string; city: string; lat: number; lng: number }> = {
  'Asia/Riyadh': { code: 'SA', city: 'Riyadh', lat: 24.7136, lng: 46.6753 },
  'Asia/Dubai': { code: 'AE', city: 'Dubai', lat: 25.2048, lng: 55.2708 },
  'Asia/Amman': { code: 'JO', city: 'Amman', lat: 31.9539, lng: 35.9106 },
  'Asia/Kuwait': { code: 'KW', city: 'Kuwait City', lat: 29.3759, lng: 47.9774 },
  'Asia/Qatar': { code: 'QA', city: 'Doha', lat: 25.2854, lng: 51.531 },
  'Asia/Bahrain': { code: 'BH', city: 'Manama', lat: 26.2285, lng: 50.586 },
  'Asia/Muscat': { code: 'OM', city: 'Muscat', lat: 23.588, lng: 58.3829 },
  'Asia/Baghdad': { code: 'IQ', city: 'Baghdad', lat: 33.3152, lng: 44.3661 },
  'Asia/Damascus': { code: 'SY', city: 'Damascus', lat: 33.5138, lng: 36.2765 },
  'Asia/Beirut': { code: 'LB', city: 'Beirut', lat: 33.8938, lng: 35.5018 },
  'Asia/Gaza': { code: 'PS', city: 'Gaza', lat: 31.5017, lng: 34.4668 },
  'Asia/Hebron': { code: 'PS', city: 'Hebron', lat: 31.5326, lng: 35.0998 },
  'Asia/Jerusalem': { code: 'PS', city: 'Jerusalem', lat: 31.7683, lng: 35.2137 },
  'Africa/Cairo': { code: 'EG', city: 'Cairo', lat: 30.0444, lng: 31.2357 },
  'Africa/Casablanca': { code: 'MA', city: 'Casablanca', lat: 33.5731, lng: -7.5898 },
  'Africa/Tunis': { code: 'TN', city: 'Tunis', lat: 36.8065, lng: 10.1815 },
  'Africa/Algiers': { code: 'DZ', city: 'Algiers', lat: 36.7538, lng: 3.0588 },
  'Africa/Tripoli': { code: 'LY', city: 'Tripoli', lat: 32.8872, lng: 13.1913 },
  'Africa/Khartoum': { code: 'SD', city: 'Khartoum', lat: 15.5007, lng: 32.5599 },
  'Asia/Aden': { code: 'YE', city: 'Sanaa', lat: 15.3694, lng: 44.191 },
  'Europe/Istanbul': { code: 'TR', city: 'Istanbul', lat: 41.0082, lng: 28.9784 },
}

async function fetchJsonWithTimeout(url: string): Promise<Record<string, unknown> | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    const data = (await res.json()) as unknown
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

// Module-level cache — fetch runs once for the whole app lifetime
let cached: Promise<IpLocation | null> | null = null

async function resolveIpLocation(): Promise<IpLocation | null> {
  // 1. Primary: ipwho.is (CORS-friendly, no rate-limit API key needed)
  const ipwho = await fetchJsonWithTimeout('https://ipwho.is/')
  if (
    ipwho &&
    ipwho.success !== false &&
    typeof ipwho.country_code === 'string' &&
    ipwho.country_code.length === 2
  ) {
    return {
      countryCode: ipwho.country_code.toUpperCase(),
      city: typeof ipwho.city === 'string' && ipwho.city ? ipwho.city : null,
      lat: typeof ipwho.latitude === 'number' ? ipwho.latitude : 24.7136,
      lng: typeof ipwho.longitude === 'number' ? ipwho.longitude : 46.6753,
    }
  }

  // 2. Secondary: ipapi.co
  const ipapi = await fetchJsonWithTimeout('https://ipapi.co/json/')
  if (
    ipapi &&
    typeof ipapi.country_code === 'string' &&
    ipapi.country_code.length === 2
  ) {
    return {
      countryCode: ipapi.country_code.toUpperCase(),
      city: typeof ipapi.city === 'string' && ipapi.city ? ipapi.city : null,
      lat: typeof ipapi.latitude === 'number' ? ipapi.latitude : 24.7136,
      lng: typeof ipapi.longitude === 'number' ? ipapi.longitude : 46.6753,
    }
  }

  // 3. Tertiary: api.country.is (lightweight GeoIP country code lookup)
  const countryIs = await fetchJsonWithTimeout('https://api.country.is/')
  if (
    countryIs &&
    typeof countryIs.country === 'string' &&
    countryIs.country.length === 2
  ) {
    const code = countryIs.country.toUpperCase()
    const tzMatch = Object.values(TIMEZONE_COUNTRY_FALLBACK).find((entry) => entry.code === code)
    return {
      countryCode: code,
      city: tzMatch?.city ?? null,
      lat: tzMatch?.lat ?? 24.7136,
      lng: tzMatch?.lng ?? 46.6753,
    }
  }

  // 4. Offline / adblock fallback: browser IANA timezone
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const fallback = tz ? TIMEZONE_COUNTRY_FALLBACK[tz] : undefined
    if (fallback) {
      return {
        countryCode: fallback.code,
        city: fallback.city,
        lat: fallback.lat,
        lng: fallback.lng,
      }
    }
  } catch {
    // Ignore Intl errors
  }

  return null
}

function fetchIpLocation(): Promise<IpLocation | null> {
  if (!cached) {
    cached = resolveIpLocation()
  }
  return cached
}

export function useIpLocation(): IpLocation | null {
  const [location, setLocation] = useState<IpLocation | null>(null)

  useEffect(() => {
    fetchIpLocation().then(setLocation)
  }, [])

  return location
}