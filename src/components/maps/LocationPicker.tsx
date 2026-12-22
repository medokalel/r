import { useEffect, useCallback, useState } from 'react'
import {
  APIProvider,
  Map,
  AdvancedMarker,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps'
import { cn } from '@/lib/utils'
import { useIpLocation } from '@/hooks/useIpLocation'

const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? ''

export interface LatLng {
  lat: number
  lng: number
}

export interface GeocodeAddressComponent {
  long_name: string
  short_name: string
  types: string[]
}

export interface GeocodeResult {
  formatted_address: string
  address_components: GeocodeAddressComponent[]
}

const COUNTRY_CENTERS: Record<string, LatLng> = {
  EG: { lat: 30.0444, lng: 31.2357 },
  SA: { lat: 24.7136, lng: 46.6753 },
  AE: { lat: 25.2048, lng: 55.2708 },
  QA: { lat: 25.2854, lng: 51.531 },
  KW: { lat: 29.3759, lng: 47.9774 },
  BH: { lat: 26.2235, lng: 50.5876 },
  OM: { lat: 23.588, lng: 58.3829 },
  JO: { lat: 31.9539, lng: 35.9106 },
  LB: { lat: 33.8938, lng: 35.5018 },
  IQ: { lat: 33.3152, lng: 44.3661 },
  MA: { lat: 33.5731, lng: -7.5898 },
  TN: { lat: 36.8065, lng: 10.1815 },
  DZ: { lat: 36.7538, lng: 3.0588 },
  TR: { lat: 41.0082, lng: 28.9784 },
  GB: { lat: 51.5072, lng: -0.1276 },
}

export function getCountryDefaultCenter(countryCode?: string | null): LatLng | null {
  if (!countryCode) return null
  return COUNTRY_CENTERS[countryCode.trim().toUpperCase()] ?? null
}

const FALLBACK_CENTER: LatLng = { lat: 30.0444, lng: 31.2357 }
const FALLBACK_ZOOM = 11

async function reverseGeocodeWithNominatim(loc: LatLng): Promise<GeocodeResult | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      loc.lat
    )}&lon=${encodeURIComponent(loc.lng)}&accept-language=en`
    const response = await fetch(url)
    if (!response.ok) return null
    const data = (await response.json()) as {
      display_name?: string
      address?: Record<string, string | undefined>
    }
    const addr = data.address ?? {}
    const components: GeocodeAddressComponent[] = []
    if (addr.country_code) {
      components.push({
        long_name: addr.country ?? addr.country_code.toUpperCase(),
        short_name: addr.country_code.toUpperCase(),
        types: ['country'],
      })
    }
    const city = addr.city || addr.town || addr.state || addr.county || addr.municipality
    if (city) {
      components.push({
        long_name: city,
        short_name: city,
        types: ['administrative_area_level_1', 'locality'],
      })
    }
    const district = addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district
    if (district) {
      components.push({
        long_name: district,
        short_name: district,
        types: ['sublocality', 'neighborhood'],
      })
    }
    const road = addr.road || addr.pedestrian || addr.street
    if (road) {
      components.push({
        long_name: road,
        short_name: road,
        types: ['route'],
      })
    }
    if (addr.house_number) {
      components.push({
        long_name: addr.house_number,
        short_name: addr.house_number,
        types: ['street_number'],
      })
    }
    if (addr.postcode) {
      components.push({
        long_name: addr.postcode,
        short_name: addr.postcode,
        types: ['postal_code'],
      })
    }
    return {
      formatted_address: data.display_name || `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`,
      address_components: components,
    }
  } catch {
    return null
  }
}

interface GeocoderLayerProps {
  value: LatLng | null | undefined
  onAddress?: (address: string) => void
  onResult?: (result: GeocodeResult) => void
}

function GeocoderLayer({ value, onAddress, onResult }: GeocoderLayerProps) {
  const geocodingLib = useMapsLibrary('geocoding')

  const geocode = useCallback(
    (loc: LatLng) => {
      if (!geocodingLib) {
        void reverseGeocodeWithNominatim(loc).then((fallback) => {
          if (fallback) {
            onAddress?.(fallback.formatted_address)
            onResult?.(fallback)
          }
        })
        return
      }
      const geocoder = new geocodingLib.Geocoder()
      geocoder.geocode({ location: loc }, (results, status) => {
        if (status === 'OK' && results?.[0]) {
          onAddress?.(results[0].formatted_address)
          onResult?.(results[0])
        } else {
          void reverseGeocodeWithNominatim(loc).then((fallback) => {
            if (fallback) {
              onAddress?.(fallback.formatted_address)
              onResult?.(fallback)
            }
          })
        }
      })
    },
    [geocodingLib, onAddress, onResult]
  )

  useEffect(() => {
    if (value) geocode(value)
    else onAddress?.('')
  }, [value, geocode, onAddress])

  return null
}

function OsmFallbackMap({
  center,
  value,
  readOnly,
  onChange,
  onAddressChange,
  onGeocodeResult,
  className,
}: {
  center: LatLng
  value?: LatLng | null
  readOnly: boolean
  onChange?: (loc: LatLng) => void
  onAddressChange?: (address: string) => void
  onGeocodeResult?: (result: GeocodeResult) => void
  className?: string
}) {
  const active = value ?? center
  const delta = value ? 0.015 : 0.06
  const bbox = `${(active.lng - delta).toFixed(5)}%2C${(active.lat - delta).toFixed(5)}%2C${(
    active.lng + delta
  ).toFixed(5)}%2C${(active.lat + delta).toFixed(5)}`
  const markerParam = value
    ? `&marker=${encodeURIComponent(value.lat)}%2C${encodeURIComponent(value.lng)}`
    : ''
  const embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik${markerParam}`

  useEffect(() => {
    if (!value) {
      onAddressChange?.('')
      return
    }
    let cancelled = false
    void reverseGeocodeWithNominatim(value).then((res) => {
      if (cancelled || !res) return
      onAddressChange?.(res.formatted_address)
      onGeocodeResult?.(res)
    })
    return () => {
      cancelled = true
    }
  }, [value, onAddressChange, onGeocodeResult])

  return (
    <div className={cn('relative overflow-hidden rounded-[8px] border border-[#e5e9f2] bg-[#eef2f7]', className)}>
      <iframe
        title="Company Location Map"
        src={embedSrc}
        className="h-full w-full border-0"
        loading="lazy"
      />
      {!readOnly && onChange && !value && (
        <button
          type="button"
          onClick={() => onChange(center)}
          className="absolute bottom-3 start-3 rounded-[8px] border border-[#1236a3]/20 bg-white/95 px-3 py-1.5 text-[12px] font-semibold text-[#1236a3] shadow-md backdrop-blur-xs transition hover:bg-[#f3f6fd]"
        >
          📍 {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
        </button>
      )}
    </div>
  )
}

interface MapInit {
  center: LatLng
  zoom: number
}

interface LocationPickerProps {
  value?: LatLng | null
  countryCode?: string | null
  onChange?: (loc: LatLng) => void
  onAddressChange?: (address: string) => void
  onGeocodeResult?: (result: GeocodeResult) => void
  className?: string
  readOnly?: boolean
}

export function LocationPicker({
  value,
  countryCode,
  onChange,
  onAddressChange,
  onGeocodeResult,
  className,
  readOnly = false,
}: LocationPickerProps) {
  const ipLocation = useIpLocation()
  const [timedOut, setTimedOut] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 2500)
    return () => clearTimeout(t)
  }, [])

  const countryCenter = getCountryDefaultCenter(countryCode)
  const mapInit: MapInit | null = value
    ? { center: value, zoom: 14 }
    : countryCenter
      ? { center: countryCenter, zoom: 11 }
      : ipLocation
        ? { center: { lat: ipLocation.lat, lng: ipLocation.lng }, zoom: 12 }
        : timedOut
          ? { center: FALLBACK_CENTER, zoom: FALLBACK_ZOOM }
          : null

  if (!API_KEY) {
    if (!mapInit) {
      return (
        <div className={cn('flex items-center justify-center overflow-hidden rounded-[8px] bg-[#e8edf2] text-neutral-400', className)}>
          <svg className="animate-spin" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="32" strokeDashoffset="12" />
          </svg>
        </div>
      )
    }
    return (
      <OsmFallbackMap
        center={mapInit.center}
        value={value}
        readOnly={readOnly}
        onChange={onChange}
        onAddressChange={onAddressChange}
        onGeocodeResult={onGeocodeResult}
        className={className}
      />
    )
  }

  return (
    <APIProvider apiKey={API_KEY}>
      <div className={cn('overflow-hidden rounded-[8px]', className)}>
        {!mapInit ? (
          <div className="flex h-full w-full items-center justify-center bg-[#e8edf2] text-neutral-400">
            <svg className="animate-spin" width="24" height="24" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="32" strokeDashoffset="12" />
            </svg>
          </div>
        ) : (
          <Map
            defaultCenter={mapInit.center}
            defaultZoom={mapInit.zoom}
            gestureHandling={readOnly ? 'none' : 'greedy'}
            disableDefaultUI={readOnly}
            mapId="icasco-map"
            onClick={
              !readOnly && onChange
                ? (e: MapMouseEvent) => {
                    if (e.detail.latLng)
                      onChange({ lat: e.detail.latLng.lat, lng: e.detail.latLng.lng })
                  }
                : undefined
            }
            style={{ width: '100%', height: '100%' }}
          >
            {value && <AdvancedMarker position={value} />}
          </Map>
        )}
      </div>
      {(onAddressChange || onGeocodeResult) && (
        <GeocoderLayer value={value} onAddress={onAddressChange} onResult={onGeocodeResult} />
      )}
    </APIProvider>
  )
}
