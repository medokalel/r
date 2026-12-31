import { useMemo } from 'react'
import { TRAVEL_CITIES_MOCK } from '@/lib/api/travelPolicyMockData'
import type { TravelCityOption } from '@/lib/travelCities'

/** The curated cities as options. A SearchableSelect with `moreOptions={fetchAllTravelCityOptions}` finds every other city. */
export function useTravelCityOptions(isArabic: boolean): TravelCityOption[] {
  return useMemo(
    () => TRAVEL_CITIES_MOCK.map((city) => ({ value: city.key, label: `${isArabic ? city.nameAr : city.name} (${city.country})` })),
    [isArabic]
  )
}
