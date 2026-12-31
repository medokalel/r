/** The world's states and cities, one small file per country (made by vite.config.ts from the `country-state-city` data). */
export interface CountryPlaces {
  /** [code, name] */
  states: [string, string][]
  /** [name, state code, latitude, longitude] */
  cities: [string, string, string, string][]
}

const files = new Map<string, Promise<unknown>>()

function read<T>(name: string, empty: T): Promise<T> {
  let file = files.get(name)
  if (!file) {
    file = fetch(`/places/${name}.json`)
      .then((response) => response.json())
      .catch(() => {
        files.delete(name) // a lost connection is tried again next time
        return empty
      })
    files.set(name, file)
  }
  return file as Promise<T>
}

const NO_PLACES: CountryPlaces = { states: [], cities: [] }
export const placesOf = async (country: string) => (country ? read(country.toUpperCase(), NO_PLACES) : NO_PLACES)
/** Every city of the world as `COUNTRY:state:name`. */
export const allCityNames = () => read<string[]>('cities', [])
