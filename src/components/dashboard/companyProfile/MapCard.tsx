import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { AppIcon, LocationAddIcon, MapPinIcon } from '@/components/icons'
import {
  LocationPicker,
  getCountryDefaultCenter,
  type GeocodeResult,
  type LatLng,
} from '@/components/maps/LocationPicker'
import { useIpLocation } from '@/hooks/useIpLocation'
import { profileCardClassName } from './constants'
import { CardHeader } from './Primitives'
import { useProfileForm } from './ProfileFormContext'

const DEFAULT_FALLBACK_LOCATION: LatLng = { lat: 30.0444, lng: 31.2357 }

interface MapCardProps {
  location: LatLng | null
  countryCode?: string | null
  onLocationChange: (location: LatLng | null) => void
  onGeocodeResult?: (result: GeocodeResult) => void
}

export function MapCard({ location, countryCode, onLocationChange, onGeocodeResult }: MapCardProps) {
  const { t } = useTranslation()
  const { form } = useProfileForm()
  const ipLocation = useIpLocation()
  const [address, setAddress] = useState('')
  const [locating, setLocating] = useState(false)
  const effectiveCountry = countryCode ?? form.country ?? form.countryCode

  const handleButtonClick = () => {
    if (location) {
      onLocationChange(null)
      setAddress('')
      return
    }

    const countryCenter = getCountryDefaultCenter(effectiveCountry)
    const fallback: LatLng =
      countryCenter ??
      (ipLocation ? { lat: ipLocation.lat, lng: ipLocation.lng } : DEFAULT_FALLBACK_LOCATION)

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setLocating(true)
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false)
          onLocationChange({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        },
        () => {
          setLocating(false)
          onLocationChange(fallback)
        },
        { enableHighAccuracy: true, timeout: 4000 }
      )
    } else {
      onLocationChange(fallback)
    }
  }

  return (
    <div className={profileCardClassName}>
      <CardHeader title={t('companyProfile.mapCard.title')} />
      <LocationPicker
        value={location}
        countryCode={effectiveCountry}
        onChange={onLocationChange}
        onAddressChange={setAddress}
        onGeocodeResult={onGeocodeResult}
        className="h-[340px] sm:h-[380px]"
      />
      {address && (
        <div className="flex items-start gap-2 rounded-[8px] bg-[#f3f6fd] px-3 py-2">
          <AppIcon icon={MapPinIcon} size={16} className="mt-0.5 shrink-0 text-primary" />
          <p className="text-[14px] leading-[1.6] text-neutral-700">{address}</p>
        </div>
      )}
      <Button
        variant="outline"
        size="lg"
        className="w-full"
        disabled={locating}
        icon={<AppIcon icon={LocationAddIcon} size={20} />}
        iconPosition="start"
        onClick={handleButtonClick}
      >
        {locating
          ? t('common.loading')
          : location
            ? t('companyProfile.mapCard.changeLocation')
            : t('companyProfile.mapCard.setLocation')}
      </Button>
    </div>
  )
}
