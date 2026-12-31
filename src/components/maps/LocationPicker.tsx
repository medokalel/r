import { useEffect, useCallback, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  APIProvider,
  Map,
  AdvancedMarker,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps'
import { AppIcon, MapPinIcon } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { toast } from '@/lib/toast'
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

const PIN = L.divIcon({
  className: '',
  iconSize: [32, 40],
  iconAnchor: [16, 38],
  html: '<svg width="32" height="40" viewBox="0 0 32 40"><path d="M16 1C7.7 1 1 7.6 1 15.8 1 26.500 16 39 16 39s15-12.500 15-23.200C31 7.600 24.300 1 16 1z" fill="#1236a3" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15.500" r="5.500" fill="#fff"/></svg>',
})

/** The map without a Google key: a press anywhere puts the pin there. */
function OsmMap({ center, zoom, value, readOnly, onChange, onAddressChange, onGeocodeResult, className }: MapInit & Omit<LocationPickerProps, 'countryCode'>) {
  const { t } = useTranslation()
  const boxRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const pinRef = useRef<L.Marker | null>(null)
  const pressedRef = useRef(false)
  const pick = useEffectEvent((at: L.LatLng) => {
    if (readOnly) return
    const { lat, lng } = at.wrap()
    pressedRef.current = true // the map stays where the person is looking
    onChange?.({ lat, lng })
  })
  const start = useEffectEvent((box: HTMLDivElement) => L.map(box, { center, zoom, scrollWheelZoom: !readOnly }))
  const show = useEffectEvent((res: GeocodeResult) => {
    onAddressChange?.(res.formatted_address)
    onGeocodeResult?.(res)
  })
  const clear = useEffectEvent(() => onAddressChange?.(''))
  const wantsAddress = Boolean(onAddressChange || onGeocodeResult)

  useEffect(() => {
    const box = boxRef.current!
    const map = start(box)
    mapRef.current = map
    // OpenStreetMap refuses requests that do not say which site they come from
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(map)
    map.on('click', (event) => pick(event.latlng))
    map.on('keypress', ({ originalEvent }) => {
      if (originalEvent.key === 'Enter') pick(map.getCenter())
    })
    const resized = new ResizeObserver(() => map.invalidateSize())
    resized.observe(box)
    return () => {
      resized.disconnect()
      map.remove()
      mapRef.current = pinRef.current = null
    }
  }, [])

  const { lat, lng } = value ?? {}
  useEffect(() => {
    const map = mapRef.current!
    pinRef.current?.remove()
    pinRef.current = null
    if (lat === undefined || lng === undefined) {
      clear()
      return
    }
    pinRef.current = L.marker([lat, lng], { icon: PIN, interactive: false, keyboard: false }).addTo(map)
    if (!pressedRef.current) map.setView([lat, lng], 16)
    pressedRef.current = false
    if (!wantsAddress) return
    let cancelled = false
    void reverseGeocodeWithNominatim({ lat, lng }).then((res) => {
      if (!cancelled && res) show(res)
    })
    return () => {
      cancelled = true
    }
  }, [lat, lng, wantsAddress])

  // the country or the visitor's place can be known only after the map is drawn
  useEffect(() => {
    if (lat === undefined) mapRef.current!.setView([center.lat, center.lng], zoom)
  }, [center.lat, center.lng, zoom, lat])

  return <div ref={boxRef} dir="ltr" role="application" aria-label={t('map.label')} className={cn('isolate overflow-hidden rounded-[8px] border border-[#e5e9f2] bg-[#eef2f7]', !readOnly && 'cursor-crosshair', className)} />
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

/** Under every map that can be changed: the browser's own position, or a press on the map. */
function WithMyLocation({ children, onChange }: { children: ReactNode; onChange: (loc: LatLng) => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const find = () => {
    const failed = () => {
      setBusy(false)
      toast.error(t('map.locationFailed'))
    }
    if (!navigator.geolocation) return failed()
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false)
        onChange({ lat: coords.latitude, lng: coords.longitude })
      },
      failed,
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    )
  }
  return (
    <div className="flex w-full flex-col gap-2">
      {children}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={find} icon={<AppIcon icon={MapPinIcon} size={16} />}>
          {t(busy ? 'map.locating' : 'map.useMyLocation')}
        </Button>
        <p className="text-[13px] text-neutral-600">{t('map.pressHint')}</p>
      </div>
    </div>
  )
}

export function LocationPicker(props: LocationPickerProps) {
  const map = <PickerMap {...props} />
  return props.onChange && !props.readOnly ? <WithMyLocation onChange={props.onChange}>{map}</WithMyLocation> : map
}

function PickerMap({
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
      <OsmMap
        {...mapInit}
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
