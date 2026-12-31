import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { AppIcon, MapPinIcon } from '@/components/icons'
import {
  LocationPicker,
  type GeocodeResult,
  type LatLng,
} from '@/components/maps/LocationPicker'
import { profileCardClassName } from './constants'
import { CardHeader } from './Primitives'
import { useProfileForm } from './ProfileFormContext'

interface MapCardProps {
  location: LatLng | null
  countryCode?: string | null
  onLocationChange: (location: LatLng | null) => void
  onGeocodeResult?: (result: GeocodeResult) => void
}

export function MapCard({ location, countryCode, onLocationChange, onGeocodeResult }: MapCardProps) {
  const { t } = useTranslation()
  const { form } = useProfileForm()
  const [address, setAddress] = useState('')
  const effectiveCountry = countryCode ?? form.country ?? form.countryCode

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
      {location && (
        <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => onLocationChange(null)}>
          {t('companyProfile.mapCard.changeLocation')}
        </Button>
      )}
    </div>
  )
}
