import type { PersonnelSeedEntry } from './personnelSeed'
import type { RelationshipSeedEntry, UnavailabilitySeedEntry } from './registerSeed'

/**
 * The personnel the audit team rules work from: the CAB's employees with their availability and
 * impartiality records. Filled from the API by `personnelRegisterApi`; empty until then.
 */
export interface PersonnelRegister {
  people: PersonnelSeedEntry[]
  unavailability: UnavailabilitySeedEntry[]
  relationships: RelationshipSeedEntry[]
  /** Person id -> date the annual impartiality declaration is valid until (null: none on file). */
  annualDeclarations: Record<string, string | null>
  /** Person id -> who signed that declaration and when. */
  annualSigned?: Record<string, { by: string; at: string }>
}

const EMPTY: PersonnelRegister = { people: [], unavailability: [], relationships: [], annualDeclarations: {} }

let register: PersonnelRegister = EMPTY

export const getRegister = (): PersonnelRegister => register
export const setRegister = (next: PersonnelRegister): void => {
  register = next
}
export const clearRegister = (): void => {
  register = EMPTY
}

const normalise = (value: string): string => value.trim().toLowerCase()

export const findPersonById = (id: string | null | undefined): PersonnelSeedEntry | undefined =>
  id ? register.people.find((person) => person.id === id) : undefined

export const findPersonByName = (name: string): PersonnelSeedEntry | undefined =>
  register.people.find((person) => normalise(person.name) === normalise(name))
