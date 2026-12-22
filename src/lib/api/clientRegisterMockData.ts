import type { CountryCode } from '@/lib/countries'
import type { ApplicationRegisterStatus } from '@/lib/applicationStatus'

/**
 * Placeholder data for the new "Client Register" page (see WorkspacePage's
 * "Audit Clients" tile). This page has no backend yet — remove this file and
 * wire up a real `listX` API call (same shape as `clientRegistrationApi.ts`)
 * once one exists, and delete `MOCK_CLIENT_REGISTER_ENTRIES` below.
 */
export interface ClientRegisterEntry {
  id: string
  code: string
  name: string
  countryCode: CountryCode
  contactName: string
  contactEmail: string
  applicationNumber: string
  assignedTo: { name: string; avatarUrl?: string }
  status: ApplicationRegisterStatus
  /** Date the client/application record was created — shown as "Date of creation". */
  createdAt: string
}

export const MOCK_CLIENT_REGISTER_ENTRIES: ClientRegisterEntry[] = []