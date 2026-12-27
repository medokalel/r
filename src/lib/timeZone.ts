/**
 * The CAB's time zone, chosen in its profile. Every date and time its users see is shown in it, whatever
 * the clock of their own device says. No imports, so the tests can run it alone.
 */

/** '' unless the text starts with a real time zone: older profiles hold "Africa/Cairo UTC+2" or free text. */
export function zoneName(value?: string | null): string {
  const name = (value ?? '').trim().split(/\s+/)[0]
  try {
    new Intl.DateTimeFormat('en', { timeZone: name })
    return name
  } catch {
    return ''
  }
}

const deviceZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone
let cabZone: () => string | null | undefined = () => null

/** The zone times are shown in now. */
export const currentZone = () => cabZone() || deviceZone()

/**
 * Makes every date the app formats without naming a zone follow `zone()`. Done here once for all pages,
 * because JavaScript has no setting for it.
 * A calendar day is not a moment and must never move to the day before or after. It is kept as midnight,
 * in UTC (sent by the server) or on the device (picked in a calendar), so those keep their own zone.
 */
export function followTimeZone(zone: () => string | null | undefined) {
  cabZone = zone
  const Native = Intl.DateTimeFormat
  const zoneFor = (value?: Date | number): string | undefined => {
    const date = new Date(value ?? Date.now())
    if (date.getTime() % 86_400_000 === 0) return 'UTC'
    if (date.getHours() + date.getMinutes() + date.getSeconds() + date.getMilliseconds() === 0) return undefined
    return cabZone() || undefined
  }
  const create = (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) => {
    const format = new Native(locales, options)
    if (options?.timeZone) return format
    const at = (value?: Date | number) => new Native(locales, { ...options, timeZone: zoneFor(value) })
    return Object.defineProperties(format, {
      format: { value: (value?: Date | number) => at(value).format(value) },
      formatToParts: { value: (value?: Date | number) => at(value).formatToParts(value) },
    })
  }
  Intl.DateTimeFormat = new Proxy(Native, {
    construct: (_target, [locales, options]) => create(locales, options),
    apply: (_target, _this, [locales, options]) => create(locales, options),
  })
  for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
    const native = Date.prototype[name]
    Date.prototype[name] = function (this: Date, locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      return native.call(this, locales, options?.timeZone ? options : { ...options, timeZone: zoneFor(this) })
    }
  }
}

/** The calendar day, YYYY-MM-DD, a moment falls on for the CAB; a calendar day stays itself. '' when it is no date. */
export const isoDay = (value: Date | string | number) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('sv-SE')
}
/** The CAB's calendar day, YYYY-MM-DD. */
export const isoToday = () => isoDay(new Date())
/** The same day as a date for calendars and date fields. */
export const today = () => new Date(`${isoToday()}T00:00:00`)
/** The CAB's day and time, YYYY-MM-DD HH:mm. */
export const isoNow = () => new Date().toLocaleString('sv-SE').slice(0, 16)

/** Every zone of a country; [] when the browser cannot tell. */
function zonesOf(country: string): string[] {
  try {
    const locale = new Intl.Locale(`und-${country}`) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] }
    return locale.getTimeZones?.() ?? locale.timeZones ?? []
  } catch {
    return []
  }
}

/** The zone to propose for a country; '' when it has several and the device is in none of them. */
export function zoneOfCountry(country: string): string {
  const zones = zonesOf(country)
  if (zones.length === 1) return zones[0]
  const device = deviceZone()
  return !zones.length || zones.includes(device) ? device : ''
}

let labels: Map<string, string> | undefined
/** "Africa/Cairo (UTC+2)", with the clock change of the given day; '' for no zone. */
export const zoneLabel = (zone: string, day?: string) => {
  if (!zone) return ''
  const at = day ? new Date(day) : undefined
  const offset = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(at).find((part) => part.type === 'timeZoneName')
  // isolated, so an Arabic page does not turn the brackets and the sign around
  return `\u2066${zone.replace(/_/g, ' ')} (${(offset?.value ?? '').replace('GMT', 'UTC')})\u2069`
}

/** Every zone for a dropdown, the country's own first; `selected` is always among them. */
export function timeZoneOptions(country = '', selected = ''): { value: string; label: string }[] {
  labels ??= new Map(['UTC', ...Intl.supportedValuesOf('timeZone')].map((zone) => [zone, zoneLabel(zone)]))
  const zones = new Set([...zonesOf(country), ...(selected ? [selected] : []), ...labels.keys()])
  return [...zones].map((zone) => ({ value: zone, label: labels!.get(zone) ?? zoneLabel(zone) }))
}
