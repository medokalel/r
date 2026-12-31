import { allCityNames, placesOf } from '@/lib/places'
import { TRAVEL_CITIES_MOCK } from '@/lib/api/travelPolicyMockData'
import type { TravelPlace } from '@/lib/travelCostEstimate'
import type { TravelCity } from '@/lib/travelPolicyTypes'

export interface TravelCityOption {
  value: string
  label: string
}

/**
 * Every city of the world as a searchable option (~150k rows, so only once someone searches). Keys are lowercase
 * `country:state:name` so they survive the API's lowercasing. Curated cities keep their own short keys and are not
 * repeated here.
 */
export async function fetchAllTravelCityOptions(): Promise<TravelCityOption[]> {
  const curatedNames = new Set(TRAVEL_CITIES_MOCK.map((city) => `${city.country}:${city.name}`.toLowerCase()))
  const options: TravelCityOption[] = []
  for (const key of await allCityNames()) {
    const [country, , ...rest] = key.split(':')
    const name = rest.join(':')
    if (!curatedNames.has(`${country}:${name}`.toLowerCase())) options.push({ value: key.toLowerCase(), label: `${name} (${country})` })
  }
  return options.sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
}

/** The cities of one country with their coordinates. */
const citiesOf = async (country: string): Promise<TravelPlace[]> =>
  (await placesOf(country)).cities.map(([name, state, latitude, longitude]) => ({
    key: `${country}:${state}:${name}`.toLowerCase(),
    name,
    country: country.toUpperCase(),
    latitude: Number(latitude),
    longitude: Number(longitude),
  }))

const curatedPlace = (city: TravelCity): TravelPlace => ({
  key: city.key,
  name: city.name,
  country: city.country,
  latitude: city.latitude,
  longitude: city.longitude,
})

/** A city with its country and coordinates, from a key the travel policy page uses (curated or `country:state:name`). */
export async function resolveTravelCity(key: string): Promise<TravelPlace | null> {
  const curated = TRAVEL_CITIES_MOCK.find((city) => city.key === key)
  if (curated) return curatedPlace(curated)
  const country = key.split(':')[0]
  return (country && (await citiesOf(country)).find((city) => city.key === key)) || null
}

/** First city called `name` (or its governorate's saved code), preferring the curated list; `country` (ISO code) narrows the dataset search. */
export async function findTravelCityByName(name: string, country?: string): Promise<TravelPlace | null> {
  const governorate = country && (await placesOf(country)).states.find(([code]) => code === name.trim())?.[1]
  const wanted = (governorate || name.trim()).toLowerCase()
  if (!wanted) return null
  const curated = TRAVEL_CITIES_MOCK.find(
    (city) => (city.name.toLowerCase() === wanted || city.nameAr === name.trim()) && (!country || city.country === country.toUpperCase()),
  )
  if (curated) return curatedPlace(curated)
  return (country && (await citiesOf(country)).find((city) => city.name.toLowerCase() === wanted)) || null
}
