import {
  getCabAvailabilityRegister,
  getCabImpartialityRegister,
  listCabEmployees,
  type CabEmployee,
} from '@/lib/api/cabEmployeesApi'
import { getAuthSession } from '@/lib/authStorage'
import { getCountryOptions } from '@/lib/countries'
import { inPlan } from '@/lib/subscription/store'
import type { RelationshipType, UnavailabilityReason } from './catalog'
import { getRegister, setRegister, type PersonnelRegister } from './personnelRegister'
import type { PersonnelSeedEntry } from './personnelSeed'

/** Loads the personnel register from the CAB employee, availability and impartiality APIs. */

const TTL_MS = 120_000
const NO_EXPIRY = '2099-12-31'

const COMPETENCE_ROLE: Record<string, string> = {
  LEAD_AUDITOR: 'Lead Auditor',
  AUDITOR: 'Auditor',
  FREELANCE_AUDITOR: 'Auditor',
}
const LANGUAGE_CODE: Record<string, string> = {
  arabic: 'ar', english: 'en', french: 'fr', spanish: 'es', german: 'de', turkish: 'tr', urdu: 'ur', hindi: 'hi', italian: 'it', russian: 'ru', chinese: 'zh',
}
const RELATIONSHIP_TYPE: Record<string, RelationshipType> = {
  CONSULTANCY: 'CONSULTANCY',
  INTERNAL_AUDIT: 'INTERNAL_AUDIT',
  EMPLOYMENT: 'EMPLOYMENT',
  FAMILY_FINANCIAL_INTEREST: 'FAMILY',
  PREVIOUS_CERTIFICATION_DECISION: 'CERTIFICATION_DECISION',
}
/** The reason of an availability period is free text; map it to the closest known reason. */
const reasonOf = (text: string | null | undefined): UnavailabilityReason => {
  const value = text ?? ''
  if (/leave|vacation|holiday/i.test(value)) return 'LEAVE'
  if (/train|course/i.test(value)) return 'TRAINING'
  if (/sick|ill/i.test(value)) return 'SICK'
  if (/assign|audit|project/i.test(value)) return 'OTHER_ASSIGNMENT'
  return 'OTHER'
}

const day = (value?: string | null): string => (value ? value.slice(0, 10) : '')
const initialsOf = (name: string): string =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
const standardOf = (label: string): string => label.match(/ISO(?:\/IEC)?\s*\d{4,5}/i)?.[0].replace(/\s+/g, ' ') ?? label.trim()

let countryNames: Map<string, string> | null = null
const countryName = (code?: string | null): string => {
  if (!code) return ''
  countryNames ??= new Map(getCountryOptions('en').map((option) => [option.code, option.name]))
  return countryNames.get(code.toUpperCase()) ?? code
}

/** An employee as the team rules see them. */
export function employeeToPerson(employee: CabEmployee): PersonnelSeedEntry {
  const name = employee.fullName?.trim() || employee.user.fullName
  const standards = [
    ...new Set([
      ...(employee.standardsCompetence ?? []).map((entry) => standardOf(entry.standard)),
      ...(employee.schemes ?? []).map(standardOf),
    ]),
  ]
  const iafCodes = [
    ...new Set([...(employee.iafCodes ?? []), ...(employee.standardsCompetence ?? []).flatMap((entry) => entry.iafCodes ?? [])]),
  ].sort()
  const start = day(employee.employmentStartDate)
  const title = employee.professionalRole ?? ''
  const roles = [title, ...(employee.extraRoles ?? [])]
  const auditsAs = ['LEAD_AUDITOR', 'AUDITOR'].find((role) => roles.includes(role)) ?? title
  return {
    id: employee.id,
    name,
    initials: initialsOf(name),
    jobRole: title,
    roles,
    competenceRole: COMPETENCE_ROLE[auditsAs] ?? auditsAs,
    email: employee.email ?? employee.user.email,
    phone: employee.phone ?? '',
    country: countryName(employee.baseCountry) || employee.scopeCountry || '',
    standards,
    iafCodes,
    startDate: start,
    authorizedUntil: day(employee.scopeExpiryDate) || day(employee.expiryDate) || NO_EXPIRY,
    qualification: '',
    fieldOfStudy: '',
    experienceYears: start ? Math.max(0, new Date().getFullYear() - Number(start.slice(0, 4))) : 0,
    baseCity: employee.baseCity ?? '',
    languages: (employee.auditLanguages ?? []).map((language) => LANGUAGE_CODE[language.trim().toLowerCase()] ?? language.trim().slice(0, 2).toLowerCase()),
  }
}

async function fetchRegister(): Promise<PersonnelRegister> {
  const listed = await listCabEmployees({ limit: 100 })
  const employees = (Array.isArray(listed) ? listed : (listed.employees ?? listed.items ?? [])).filter(
    (employee) => employee.status === 'ACTIVE',
  )
  const people = employees.map(employeeToPerson)

  const impartiality = inPlan('COMPETENCE_IMPARTIALITY') ? await getCabImpartialityRegister().catch(() => ({ register: [] })) : { register: [] }
  const annualDeclarations: PersonnelRegister['annualDeclarations'] = {}
  const annualSigned: PersonnelRegister['annualSigned'] = {}
  const relationships: PersonnelRegister['relationships'] = []
  for (const entry of impartiality.register) {
    const annual = entry.annualDeclaration
    annualDeclarations[entry.employeeId] = annual?.isActive ? (day(annual.validUntil) || NO_EXPIRY) : null
    if (annual?.isActive) annualSigned[entry.employeeId] = { by: annual.signedBy, at: day(annual.signedAt) }
    for (const relationship of entry.relationships) {
      relationships.push({
        id: relationship.id,
        personId: entry.employeeId,
        // The register API returns the client's name flat; older shapes nest it.
        clientName: (relationship as { clientName?: string }).clientName ?? relationship.client?.name ?? '',
        type: RELATIONSHIP_TYPE[relationship.relationshipType] ?? 'OTHER',
        description: relationship.description ?? '',
        startDate: day(relationship.startDate) || null,
        endDate: day(relationship.endDate) || null,
        reviewStatus: 'CONFIRMED',
      })
    }
  }

  const { periods } = inPlan('COMPETENCE_AVAILABILITY') ? await getCabAvailabilityRegister().catch(() => ({ periods: [] })) : { periods: [] }
  const unavailability: PersonnelRegister['unavailability'] = periods.map((period) => ({
    id: period.id,
    personId: period.employeeId,
    startDate: day(period.startDate),
    endDate: day(period.endDate),
    reason: reasonOf(period.reason),
    notes: period.notes ?? period.reason ?? '',
  }))

  return { people, unavailability, relationships, annualDeclarations, annualSigned }
}

let loadedAt = 0
let loadedForSessionKey = ''
let inFlight: Promise<PersonnelRegister> | null = null

function currentSessionKey(): string {
  try {
    const s = getAuthSession()
    return `${s?.user?.id ?? ''}|${s?.cab?.id ?? ''}`
  } catch {
    return ''
  }
}

/** The register, loaded once a minute at most per signed-in CAB session. Pass `force` after changing people or records. */
export function loadPersonnelRegister(force = false): Promise<PersonnelRegister> {
  const sessionKey = currentSessionKey()
  if (!force && loadedAt && loadedForSessionKey === sessionKey && Date.now() - loadedAt < TTL_MS) {
    return Promise.resolve(getRegister())
  }
  inFlight ??= fetchRegister()
    .then((next) => {
      setRegister(next)
      loadedAt = Date.now()
      loadedForSessionKey = sessionKey
      return next
    })
    .finally(() => {
      inFlight = null
    })
  return inFlight
}
