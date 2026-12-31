import type { CabAccreditationRecord, CabProfile } from '@/lib/api/cabApi'

const letters = (text: string) => text.toUpperCase().replace(/ISO\/IEC|\bVERSION \d+|[^\p{L}\p{N}]/gu, (part) => (part === 'ISO/IEC' ? 'ISO' : ''))

/** "ISO 9001:2015" on a certificate and "ISO 9001 — QMS" in the CAB's setup are the same scheme, and so are "ISO/IEC 27001" and "ISO 27001 — ISMS". */
export const isScheme = (name: string, standard: string) => {
  const key = letters(standard.split(/[:—–]/)[0])
  return key !== '' && letters(name).startsWith(key)
}

/**
 * Whether the CAB is accredited for every standard of a certificate ("ISO 9001, ISO 14001").
 * A record still in APPLICANT status is not an accreditation yet, so it does not count as one.
 */
export function isAccreditedForStandards(cab: Pick<CabProfile, 'schemes' | 'accreditations'>, standards: string): boolean {
  const held = cab.accreditations.filter((acc: CabAccreditationRecord) => (acc.status ?? 'ACTIVE').toUpperCase() !== 'APPLICANT')
  return standards.split(',').every((standard) => {
    const linked = cab.schemes.filter((scheme) => isScheme(scheme.schemeName, standard)).map((scheme) => scheme.accreditationRecordId)
    return held.some((acc) => (acc.id && linked.includes(acc.id)) || isScheme(acc.accreditationStandard ?? '', standard))
  })
}
