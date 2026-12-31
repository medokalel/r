import { parsePhoneNumberFromString } from 'libphonenumber-js'
import type { TFunction } from 'i18next'
import type { CountryCode } from '@/lib/countries'
import { formatPhoneNumber } from '@/lib/api/authApi'
import {
  SLOT_BY_DOCUMENT_TYPE,
  documentGroupForSlot,
  documentTypeForSlot,
  slotAppliesToCountry,
  slotFromStampedOriginalName,
  stampedOriginalName,
} from '@/lib/documentSlots'
import { asksDesign } from '@/components/dashboard/entityData/applicationFieldRules'
import { isoDay } from '@/lib/timeZone'
import type {
  OrgDocument,
  OrganizationProfileData,
  SaveProfileRequest,
} from '@/lib/api/organizationProfileApi'
import type {
  ApplicationBranch,
  ApplicationCertificate,
  ApplicationDocument,
  ApplicationResponse,
  CertificateAnswer,
  DraftApplicationRequest,
} from '@/lib/api/certificationApplicationApi'
import {
  sectorsForIafCodes,
  standardLabels,
  standards,
  type StandardKey,
} from '@/components/dashboard/entityData/fieldTypes'
import {
  boolFromYesNo,
  createEmptyBranch,
  DOCUMENT_SLOT_TYPES,
  EMPTY_APPLICATION_FORM,
  SPEC_QUESTIONS,
  isSpecQuestionVisible,
  normaliseYesNo,
  yesNoFromBool,
  type ApplicationDocumentEntry,
  type ApplicationFormValues,
  type BranchFormValues,
} from '@/components/dashboard/entityData/applicationTypes'
import {
  normalizeLoadedSpecAnswer,
  parseFamilyTechnicalAreas,
  resolveDeviceFamilyCount,
  serializeFamilyTechnicalAreas,
} from '@/components/dashboard/entityData/specQuestionOptions'

function text(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

function emailOrUndefined(value: string): string | undefined {
  const trimmed = text(value)
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return undefined
  return trimmed
}

function httpUrl(value: string): string | undefined {
  const trimmed = text(value)
  if (!trimmed) return undefined
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? trimmed : undefined
  } catch {
    return undefined
  }
}

function uuidOrUndefined(value?: string): string | undefined {
  if (!value) return undefined
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  )
    ? value
    : undefined
}

function int(value: string): number | undefined {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** Drops undefined keys; returns undefined when nothing is left. */
/**
 * The API still types the management-system language as a single `'AR' | 'EN'`.
 * The form now holds several, so the first one keeps that legacy field filled with
 * the same value it used to carry; `systemLanguages` below carries the full list.
 */
function primarySystemLanguage(languages: string[]): 'AR' | 'EN' | undefined {
  const first = languages[0]
  if (!first) return undefined
  return first === 'english' || first === 'en' ? 'EN' : 'AR'
}

function apiSystemLanguages(languages: string[]): string[] | undefined {
  return languages.length > 0 ? languages.map((code) => code.toUpperCase()) : undefined
}

function formSystemLanguages(languages: string[] | undefined, legacy?: 'AR' | 'EN'): string[] {
  const source = languages?.length ? languages : legacy ? [legacy] : []
  return source.map((code) => code.toLowerCase())
}

function compact<T extends object>(obj: T): T | undefined {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined)
  return entries.length ? (Object.fromEntries(entries) as T) : undefined
}

const NATURE_TO_API: Record<string, string> = {
  government: 'GOVERNMENT',
  private: 'PRIVATE',
  thirdParty: 'THIRD_PARTY',
}

const NATURE_FROM_API: Record<string, string> = Object.fromEntries(
  Object.entries(NATURE_TO_API).map(([ui, api]) => [api, ui])
)

function rateToApi(rating: number | null): string | undefined {
  if (rating == null) return undefined
  if (rating >= 4) return 'HIGH'
  if (rating === 3) return 'MEDIUM'
  return 'LOW'
}

function rateFromApi(rate?: string): number | null {
  switch (rate) {
    case 'HIGH':
      return 5
    case 'MEDIUM':
      return 3
    case 'LOW':
      return 1
    default:
      return null
  }
}

function standardToCode(standard: StandardKey): string {
  return standard.toUpperCase()
}

function codeToStandard(code?: string): StandardKey | undefined {
  const key = code?.toLowerCase() as StandardKey | undefined
  return key && (standards as readonly string[]).includes(key) ? key : undefined
}

const CURRENT_SYSTEM_NAMES: Record<string, string> = {
  iso9001: 'ISO 9001',
  iso14001: 'ISO 14001',
  iso45001: 'ISO 45001',
  iso22000: 'ISO 22000',
}

const NO_BRANCH_NAME = 'No Branch'
const NO_BRANCH: ApplicationBranch = {
  // Every field is filled: the stored branch is re-validated on submit and null values are rejected.
  branchName: NO_BRANCH_NAME,
  address: 'N/A',
  employees: 0,
  employeesInScope: 0,
  shifts: 1,
  workingHours: 'N/A',
  productionLines: 0,
  weeklyHoliday: 'N/A',
  integratedSystem: false,
  centralManagement: false,
  activities: 'N/A',
  products: 'N/A',
  technicalCommunication: 'N/A',
}

function branchToApi(branch: BranchFormValues): ApplicationBranch | undefined {
  const fields = compact<ApplicationBranch>({
    branchName: text(branch.branchName),
    address: text(branch.address),
    employees: int(branch.employees),
    employeesInScope: int(branch.employeesInScope),
    shifts: int(branch.shifts),
    workingHours: text(branch.workingHours),
    productionLines: int(branch.productionLines) ?? 0,
    weeklyHoliday: text(branch.weeklyHoliday),
    phase1ExpectedDate: dayToApi(branch.phase1ExpectedDate),
    integratedSystem: boolFromYesNo(branch.integratedSystem),
    centralManagement: boolFromYesNo(branch.centralManagement),
    activities: text(branch.activities),
    products: text(branch.products),
    technicalCommunication: text(branch.technicalCommunication),
  })
  // An untouched branch row (only the default sourceBranchId) must not be sent —
  // the backend requires branchName on every stored branch
  if (!fields) return undefined
  return {
    sourceBranchId: uuidOrUndefined(branch.sourceBranchId),
    branchName: fields.branchName ?? '',
    ...fields,
  }
}

function specAnswersByCertificate(
  form: ApplicationFormValues,
  t: TFunction
): Record<string, CertificateAnswer[]> {
  const grouped: Record<string, CertificateAnswer[]> = {}
  for (const def of SPEC_QUESTIONS) {
    const raw = form.specAnswers[def.questionKey]
    if (raw == null || raw === '' || !isSpecQuestionVisible(def, form.specAnswers)) continue
    let answer: boolean | number | string = raw
    if (def.questionType === 'BOOLEAN') {
      answer = raw === 'yes'
    } else if (def.widget === 'MD9_FAMILY_TECHNICAL_AREAS') {
      const count = resolveDeviceFamilyCount(form.specAnswers)
      answer = serializeFamilyTechnicalAreas(parseFamilyTechnicalAreas(raw, count))
      if (!answer) continue
    }
    ;(grouped[def.certificateCode] ??= []).push({
      questionKey: def.questionKey,
      questionLabel: t(`accreditation.entityData.fields.spec.${def.labelKey}`),
      questionType: def.questionType,
      answer,
    })
  }
  return grouped
}

function certificatesToApi(
  form: ApplicationFormValues,
  t: TFunction
): ApplicationCertificate[] {
  const answers = specAnswersByCertificate(form, t)
  const sectorsOf = (standard: StandardKey) =>
    sectorsForIafCodes(standard, form.economicFields).map(({ sector, codes }) => ({
      sectorName: sector,
      iafCodes: codes.map(({ code: iafCode, critical }) => ({ code: iafCode, critical: critical ?? false })),
    }))
  const certificates: ApplicationCertificate[] = form.selectedStandards.map(
    (standard) => {
      const code = standardToCode(standard)
      return {
        certificateCode: code,
        certificateName: standardLabels[standard],
        sectors: sectorsOf(standard),
        answers: answers[code] ?? [],
      }
    }
  )
  const other = form.otherStandardSelected ? text(form.otherStandard) : undefined
  // ISO 9001 stands for "any standard" here: its list holds every IAF code
  if (other) certificates.push({ certificateCode: other, certificateName: other, sectors: sectorsOf('iso9001'), answers: [] })

  // Answers for standards that weren't picked are dropped — the API rejects
  // certificates without sectors, so they cannot be stored on their own
  return certificates
}

function documentsToApi(form: ApplicationFormValues): ApplicationDocument[] {
  const documents: ApplicationDocument[] = form.documents
    // the consultant's CV only belongs to a request that used a consultant
    .filter((doc) => doc.slotId !== 'consultantCv' || form.usedConsultant === 'yes')
    .map((doc) => ({
    // The closest type the server accepts; the file's own name identifies it.
    documentType: (DOCUMENT_SLOT_TYPES[doc.slotId] ??
      doc.documentType ??
      'OTHER') as ApplicationDocument['documentType'],
    fileUrl: doc.fileUrl,
    fileName: doc.fileName || null,
    originalName: doc.originalName || null,
    mimeType: doc.mimeType || null,
    fileSize: doc.fileSize || null,
  }))
  return documents
}

export function payloadFromForm(
  form: ApplicationFormValues,
  t: TFunction,
): DraftApplicationRequest {
  const legalInfo = compact({
    organizationName: text(form.organizationName),
    website: httpUrl(form.website),
    auditSiteAddress: text(form.auditSiteAddress),
    headOfficeAddress: text(form.headOfficeAddress),
    commercialRegisterNumber: text(form.commercialRegisterNumber),
    commercialRegisterFile: httpUrl(form.commercialRegisterFile),
    allProductionLinesIncluded: boolFromYesNo(form.allProductionLinesIncluded),
    excludedReason: text(form.excludedReason),
    country: form.country ?? undefined,
    city: text(form.city),
    email: emailOrUndefined(form.email),
    representativeName: text(form.representativeName),
    jobTitle: text(form.jobTitle),
    organizationNature: NATURE_TO_API[form.organizationNature],
    mobile: text(form.mobileNumber)
      ? formatPhoneNumber(form.mobileCountryCode, form.mobileNumber)
      : undefined,
    requestType: 'NEW' as const,
    mainActivity: text(form.mainActivity),
  })

  const operationalInfo = compact({
    fieldOfWork: text(form.fieldOfWork),
    economicActivity: form.economicFields.length
      ? form.economicFields.join(', ')
      : undefined,
    productsServices: text(form.productsServices),
    annualCapacity: text(form.annualCapacity),
    technicalSpecifications: text(form.technicalSpecifications),
  })

  const consultantInfo = compact({
    usedConsultant: boolFromYesNo(form.usedConsultant),
    // the follow-up questions are only shown, and only sent, when a consultant was used
    ...(form.usedConsultant === 'yes'
      ? {
          consultantName: text(form.consultantName),
          consultantCvAttached: boolFromYesNo(form.consultantCvAttached),
          consultancyMonths: int(form.consultancyMonths),
          qualificationRate: rateToApi(form.qualificationRate),
          recommendationRate: rateToApi(form.recommendationRate),
          // the 1-5 stars as picked (the coarse value above is what other screens read)
          qualificationRating: form.qualificationRate ?? undefined,
          recommendationRating: form.recommendationRate ?? undefined,
        }
      : {}),
    previousGrants: boolFromYesNo(form.previousGrants),
    systemLanguage: primarySystemLanguage(form.systemLanguages),
    systemLanguages: apiSystemLanguages(form.systemLanguages),
    easyAccess: boolFromYesNo(form.easyAccess),
    usesSubcontractors: boolFromYesNo(form.usesSubcontractors),
    safetyProcedures: boolFromYesNo(form.safetyProcedures),
    previousCertificates: text(form.otherSpecification),
    currentSystems: form.currentSystems.length
      ? form.currentSystems.map((key) => ({
          code: key.toUpperCase(),
          name: CURRENT_SYSTEM_NAMES[key] ?? key,
        }))
      : undefined,
    ...(asksDesign(form)
      ? {
          designActivity: boolFromYesNo(form.designActivity),
          designException:
            form.designActivity === 'yes'
              ? text(form.designException) ?? 'Design is an organizational activity'
              : // Never send an empty string: the API rejects it ("not allowed to be empty"),
                // which also blocked saving steps before this question was answered.
                text(form.designException),
        }
      : {}),
  })

  const declarationInfo = compact({
    certificateNameEn: text(form.certificateNameEn),
    certificateNameAr: text(form.certificateNameAr),
    certificateAddressEn: text(form.certificateAddressEn),
    certificateAddressAr: text(form.certificateAddressAr),
    certificateScopeEn: text(form.certificateScopeEn),
    certificateScopeAr: text(form.certificateScopeAr),
    signatoryName: text(form.signatoryName),
    declarationDate: dayToApi(form.declarationDate),
    agreed: form.agreed || undefined,
  })

  const branches = form.branches
    .map((branch) => branchToApi(branch))
    .filter((branch): branch is ApplicationBranch => branch !== undefined)

  const payload: DraftApplicationRequest = {}
  if (legalInfo) payload.legalInfo = legalInfo
  if (operationalInfo) payload.operationalInfo = operationalInfo
  if (consultantInfo) payload.consultantInfo = consultantInfo
  if (declarationInfo) payload.declarationInfo = declarationInfo
  // The API rejects a submit without a branch, so "no branches" is sent as a single placeholder
  // (this also replaces any previously saved branches). It carries the head count the quotation uses.
  if (form.hasBranches === 'no') {
    const solo = form.branches[0]
    payload.branches = [
      {
        ...NO_BRANCH,
        employees: (solo && int(solo.employees)) || 0,
        employeesInScope: (solo && int(solo.employeesInScope)) || 0,
      },
    ]
  } else if (branches.length) payload.branches = branches
  const certificates = certificatesToApi(form, t)
  if (certificates.length) payload.certificates = certificates
  const documents = documentsToApi(form)
  if (documents.length) payload.documents = documents
  return payload
}

/** The profile's address in one line. A street that already holds the whole line gets nothing added again. */
function addressLine(address: NonNullable<OrganizationProfileData['address']>): string {
  return [address.buildingNumber, address.district, address.city, address.postalCode].reduce<string>(
    (line, part) => (!part || line.split(/,\s*/).includes(part) ? line : line ? `${line}, ${part}` : part),
    address.street ?? '',
  )
}

/** The files the company profile and the application both ask for. A Tax Card is not the VAT certificate, so it stays out. */
const PROFILE_DOCUMENT_SLOTS = { COMMERCIAL_REGISTER: 'commercialRegister', NATIONAL_ADDRESS_CERTIFICATE: 'nationalAddress' } as const

/** Adds the files already uploaded to the company profile, for each document the application does not hold yet. */
export function withProfileDocuments(form: ApplicationFormValues, profileDocuments?: OrgDocument[] | null): ApplicationFormValues {
  const added = Object.entries(PROFILE_DOCUMENT_SLOTS).flatMap(([type, slotId]): ApplicationDocumentEntry[] => {
    const file = profileDocuments?.find((doc) => doc.documentType === type && doc.fileUrl)
    const held =
      form.documents.some((doc) => documentGroupForSlot(doc.slotId) === slotId) ||
      (slotId === 'commercialRegister' && Boolean(form.commercialRegisterFile))
    if (!file?.fileUrl || held || !slotAppliesToCountry(slotId, form.country)) return []
    return [{
      localId: `profile-${file.id}`,
      slotId,
      documentType: documentTypeForSlot(slotId),
      fileUrl: file.fileUrl,
      filePath: '',
      // no server key: removing it here must never delete the profile's own file
      fileName: '',
      originalName: stampedOriginalName(slotId, file.originalName || file.fileName || ''),
      mimeType: file.mimeType ?? '',
      fileSize: file.fileSize ?? 0,
      uploadedAt: file.uploadedAt ?? '',
    }]
  })
  if (!added.length) return form
  const register = added.find((doc) => doc.slotId === 'commercialRegister')
  return {
    ...form,
    documents: [...form.documents, ...added],
    commercialRegisterFile: register?.fileUrl ?? form.commercialRegisterFile,
  }
}

/**
 * Prefills a fresh application form from the organization profile. Only empty
 * fields are filled so nothing the user typed (or a loaded draft) is lost.
 */
export function prefillFromOrganization(
  form: ApplicationFormValues,
  data: OrganizationProfileData
): ApplicationFormValues {
  const profile = data.profile ?? {}
  const address = data.address ?? {}

  const composedAddress = addressLine(address)

  const countryCode =
    address.country && /^[A-Za-z]{2}$/.test(address.country)
      ? (address.country.toUpperCase() as CountryCode)
      : null

  return withProfileDocuments({
    ...form,
    organizationName:
      form.organizationName || profile.organizationName || data.organizationName || '',
    commercialRegisterNumber:
      form.commercialRegisterNumber || profile.commercialRegisterNumber || '',
    email: form.email || profile.email || '',
    representativeName: form.representativeName || profile.authorizedPersonName || '',
    mobileNumber: form.mobileNumber || profile.phoneNumber || '',
    mobileCountryCode:
      !form.mobileNumber && profile.phoneCountryCode
        ? parsePhoneNumberFromString(
            `${profile.phoneCountryCode}${profile.phoneNumber ?? ''}`
          )?.country as CountryCode ?? form.mobileCountryCode
        : form.mobileCountryCode,
    headOfficeAddress: form.headOfficeAddress || composedAddress,
    auditSiteAddress: form.auditSiteAddress || composedAddress,
    country: form.country ?? countryCode,
    city: form.city || address.city || '',
    allProductionLinesIncluded:
      form.allProductionLinesIncluded ||
      yesNoFromBool(profile.allProductionLinesActive),
    excludedReason: form.excludedReason || profile.inactiveReason || '',
    mainActivity:
      form.mainActivity || data.originalRegistrationData?.activity || '',
  }, data.documents)
}

// Maps the shared legal-identity fields into a partial organization-profile
// update. Only form-backed fields are sent so leftover profile rows cannot fail validation.
export function profilePayloadFromForm(
  form: ApplicationFormValues,
  snapshot: OrganizationProfileData
): SaveProfileRequest {
  const profile = compact({
    organizationName: text(form.organizationName) ?? null,
    commercialRegisterNumber: text(form.commercialRegisterNumber) ?? null,
    email: emailOrUndefined(form.email) ?? null,
    authorizedPersonName: text(form.representativeName) ?? null,
    phoneNumber: text(form.mobileNumber) ?? null,
    phoneCountryCode: text(form.mobileNumber) ? form.mobileCountryCode : undefined,
    allProductionLinesActive: boolFromYesNo(form.allProductionLinesIncluded),
    inactiveReason: text(form.excludedReason) ?? null,
  })

  const address = compact({
    country: form.country ?? undefined,
    city: text(form.city),
    // the line made from the profile itself is not a new street
    street: form.headOfficeAddress === addressLine(snapshot.address ?? {}) ? undefined : text(form.headOfficeAddress),
  })

  return {
    ...(profile ? { profile } : {}),
    ...(address ? { address } : {}),
  }
}

/** A picked day travels as midnight UTC, so it is the same day in every time zone. */
function dayToApi(date?: Date): string | undefined {
  return date && `${isoDay(date)}T00:00:00.000Z`
}

function dateFromApi(value?: string | null): Date | undefined {
  const day = value ? isoDay(value) : ''
  return day ? new Date(`${day}T00:00:00`) : undefined
}

const SLOT_FROM_DOCUMENT_TYPE: Record<string, string> = SLOT_BY_DOCUMENT_TYPE

const APP_EXTRAS_STORAGE_PREFIX = 'icasco_app_extras_v1:'

interface ApplicationLocalExtras {
  targetCabName?: string
  systemLanguages?: string[]
  /** Legacy comma-separated value from older saved drafts. */
  systemLanguage?: string
  previousGrants?: ApplicationFormValues['previousGrants']
  otherSystemSelected?: boolean
  otherSpecification?: string
  otherStandardSelected?: boolean
  otherStandard?: string
  signatoryName?: string
  signatorySignature?: string
  declarationDate?: string
  draftForm?: Partial<ApplicationFormValues> & {
    declarationDateIso?: string
  }
}

export function saveApplicationLocalExtras(
  appId: string,
  form: ApplicationFormValues,
  options?: { includeDraftSnapshot?: boolean },
): void {
  if (!appId || typeof localStorage === 'undefined') return
  try {
    const extras: ApplicationLocalExtras = {
      targetCabName: form.targetCabName || undefined,
      systemLanguages: form.systemLanguages.length ? form.systemLanguages : undefined,
      previousGrants: form.previousGrants || undefined,
      otherSystemSelected: form.otherSystemSelected || undefined,
      otherSpecification: form.otherSpecification || undefined,
      otherStandardSelected: form.otherStandardSelected || undefined,
      otherStandard: form.otherStandard || undefined,
      signatoryName: form.signatoryName || undefined,
      signatorySignature: form.signatorySignature || undefined,
      declarationDate: dayToApi(form.declarationDate),
    }
    if (options?.includeDraftSnapshot) {
      extras.draftForm = {
        usedConsultant: form.usedConsultant,
        consultantName: form.consultantName,
        consultantCvAttached: form.consultantCvAttached,
        consultancyMonths: form.consultancyMonths,
        qualificationRate: form.qualificationRate,
        recommendationRate: form.recommendationRate,
        systemLanguages: form.systemLanguages,
        easyAccess: form.easyAccess,
        safetyProcedures: form.safetyProcedures,
        usesSubcontractors: form.usesSubcontractors,
        previousGrants: form.previousGrants,
        currentSystems: form.currentSystems,
        otherSystemSelected: form.otherSystemSelected,
        otherSpecification: form.otherSpecification,
        designActivity: form.designActivity,
        designException: form.designException,
      }
    }
    localStorage.setItem(`${APP_EXTRAS_STORAGE_PREFIX}${appId}`, JSON.stringify(extras))
  } catch {
    // Ignore storage quota errors
  }
}

export function applyApplicationLocalExtras(
  appId: string | null | undefined,
  form: ApplicationFormValues,
): ApplicationFormValues {
  if (!appId || typeof localStorage === 'undefined') return form
  try {
    const raw = localStorage.getItem(`${APP_EXTRAS_STORAGE_PREFIX}${appId}`)
    if (!raw) return form
    const parsed = JSON.parse(raw) as ApplicationLocalExtras
    const snap = parsed.draftForm
    return {
      ...form,
      ...(snap
        ? {
            usedConsultant: form.usedConsultant || snap.usedConsultant || '',
            consultantName: form.consultantName || snap.consultantName || '',
            consultantCvAttached: form.consultantCvAttached || snap.consultantCvAttached || '',
            consultancyMonths: form.consultancyMonths || snap.consultancyMonths || '',
            qualificationRate: form.qualificationRate ?? snap.qualificationRate ?? null,
            recommendationRate: form.recommendationRate ?? snap.recommendationRate ?? null,
            easyAccess: form.easyAccess || snap.easyAccess || '',
            safetyProcedures: form.safetyProcedures || snap.safetyProcedures || '',
            usesSubcontractors: form.usesSubcontractors || snap.usesSubcontractors || '',
            currentSystems: form.currentSystems.length
              ? form.currentSystems
              : (snap.currentSystems ?? []),
            designActivity: form.designActivity || snap.designActivity || '',
            designException: form.designException || snap.designException || '',
          }
        : {}),
      targetCabName: parsed.targetCabName || form.targetCabName,
      systemLanguages: parsed.systemLanguages?.length
        ? parsed.systemLanguages
        : parsed.systemLanguage
          ? parsed.systemLanguage.split(',').map((code) => code.trim()).filter(Boolean)
          : form.systemLanguages,
      previousGrants: parsed.previousGrants || form.previousGrants,
      otherSystemSelected:
        parsed.otherSystemSelected ?? (Boolean(form.otherSpecification) || form.otherSystemSelected),
      otherSpecification: parsed.otherSpecification ?? form.otherSpecification,
      otherStandardSelected: parsed.otherStandardSelected ?? form.otherStandardSelected,
      otherStandard: parsed.otherStandard ?? form.otherStandard,
      signatoryName: parsed.signatoryName || form.signatoryName,
      signatorySignature: parsed.signatorySignature || form.signatorySignature,
      declarationDate: dateFromApi(parsed.declarationDate) ?? form.declarationDate,
    }
  } catch {
    return form
  }
}

export function formValuesFromApplication(
  app: ApplicationResponse
): ApplicationFormValues {
  const form: ApplicationFormValues = {
    ...EMPTY_APPLICATION_FORM,
    branches: [],
    specAnswers: {},
    selectedStandards: [],
  }

  const legal = app.legalInfo ?? {}
  form.organizationName = legal.organizationName ?? ''
  form.website = legal.website ?? ''
  form.headOfficeAddress = legal.headOfficeAddress ?? ''
  form.auditSiteAddress = legal.auditSiteAddress ?? ''
  form.commercialRegisterNumber = legal.commercialRegisterNumber ?? ''
  form.commercialRegisterFile = legal.commercialRegisterFile ?? ''
  form.allProductionLinesIncluded = yesNoFromBool(legal.allProductionLinesIncluded)
  form.excludedReason = legal.excludedReason ?? ''
  form.email = legal.email ?? ''
  form.country = (legal.country as CountryCode | undefined) ?? null
  form.city = legal.city ?? ''
  form.representativeName = legal.representativeName ?? ''
  form.jobTitle = legal.jobTitle ?? ''
  form.organizationNature = NATURE_FROM_API[legal.organizationNature ?? ''] ?? ''
  form.mainActivity = legal.mainActivity ?? ''
  if (legal.mobile) {
    const parsed = parsePhoneNumberFromString(legal.mobile)
    if (parsed?.country) {
      form.mobileCountryCode = parsed.country as CountryCode
      form.mobileNumber = parsed.nationalNumber
    } else {
      form.mobileNumber = legal.mobile
    }
  }

  const operational = app.operationalInfo ?? {}
  form.fieldOfWork = operational.fieldOfWork ?? ''
  // Older requests hold free text here; their codes were kept with the standards instead.
  form.economicFields = (operational.economicActivity ?? '').split(', ').filter((code) => /^IAF_\d{2}$/.test(code))
  if (form.economicFields.length === 0) {
    form.economicFields = [
      ...new Set(
        (app.certificates ?? [])
          .flatMap((certificate) => certificate.sectors ?? [])
          .flatMap((sector) => sector.iafCodes ?? [])
          .flatMap((iaf) => (iaf.code ? [`IAF_${iaf.code}`] : [])),
      ),
    ]
  }
  form.productsServices = operational.productsServices ?? ''
  form.annualCapacity = operational.annualCapacity ?? ''
  form.technicalSpecifications = operational.technicalSpecifications ?? ''

  const consultant = app.consultantInfo ?? {}
  form.usedConsultant = yesNoFromBool(consultant.usedConsultant)
  form.consultantName = consultant.consultantName ?? ''
  form.consultantCvAttached = yesNoFromBool(consultant.consultantCvAttached)
  form.consultancyMonths =
    consultant.consultancyMonths != null ? String(consultant.consultancyMonths) : ''
  form.qualificationRate = rateFromApi(consultant.qualificationRate)
  form.recommendationRate = rateFromApi(consultant.recommendationRate)
  form.systemLanguages = formSystemLanguages(consultant.systemLanguages, consultant.systemLanguage)
  form.easyAccess = yesNoFromBool(consultant.easyAccess)
  form.safetyProcedures = yesNoFromBool(consultant.safetyProcedures)
  form.usesSubcontractors = yesNoFromBool(consultant.usesSubcontractors)
  form.otherSpecification = consultant.previousCertificates ?? ''
  form.otherSystemSelected = Boolean(consultant.previousCertificates)
  form.previousGrants = yesNoFromBool(consultant.previousGrants ?? (consultant.previousCertificates ? true : undefined))
  form.currentSystems = (consultant.currentSystems ?? [])
    .map((system) => system.code?.toLowerCase() ?? '')
    .filter((code) => code in CURRENT_SYSTEM_NAMES)
  form.designActivity = yesNoFromBool(consultant.designActivity)
  form.designException = consultant.designException ?? ''

  const declaration = app.declarationInfo ?? {}
  form.certificateNameEn = declaration.certificateNameEn ?? ''
  form.certificateNameAr = declaration.certificateNameAr ?? ''
  form.certificateAddressEn = declaration.certificateAddressEn ?? ''
  form.certificateAddressAr = declaration.certificateAddressAr ?? ''
  form.certificateScopeEn = declaration.certificateScopeEn ?? ''
  form.certificateScopeAr = declaration.certificateScopeAr ?? ''
  form.signatoryName = declaration.signatoryName ?? ''
  form.declarationDate = dateFromApi(declaration.declarationDate)
  form.agreed = declaration.agreed ?? false

  const savedBranches = (app.branches ?? []).filter((branch) => branch.branchName !== NO_BRANCH_NAME)
  const noBranch = (app.branches ?? []).find((branch) => branch.branchName === NO_BRANCH_NAME)
  const noBranchOnly = Boolean(noBranch) && savedBranches.length === 0
  if (noBranchOnly) form.hasBranches = 'no'
  form.branches = noBranchOnly
    ? [{ ...createEmptyBranch(1), employees: String(noBranch?.employees ?? ''), employeesInScope: String(noBranch?.employeesInScope ?? '') }]
    : savedBranches.map((branch, index) => ({
    ...createEmptyBranch(index + 1),
    sourceBranchId: branch.sourceBranchId,
    branchName: branch.branchName ?? '',
    address: branch.address ?? '',
    employees: branch.employees != null ? String(branch.employees) : '',
    employeesInScope:
      branch.employeesInScope != null ? String(branch.employeesInScope) : '',
    shifts: branch.shifts != null ? String(branch.shifts) : '',
    workingHours: branch.workingHours ?? '',
    productionLines:
      branch.productionLines != null ? String(branch.productionLines) : '',
    weeklyHoliday: branch.weeklyHoliday ?? '',
    phase1ExpectedDate: dateFromApi(branch.phase1ExpectedDate),
    integratedSystem: yesNoFromBool(branch.integratedSystem),
    centralManagement: yesNoFromBool(branch.centralManagement),
    activities: branch.activities ?? '',
    products: branch.products ?? '',
    technicalCommunication: branch.technicalCommunication ?? '',
  }))

  for (const certificate of app.certificates ?? []) {
    const standard = codeToStandard(certificate.certificateCode)
    if (standard) form.selectedStandards.push(standard)
    else if (certificate.certificateName) {
      form.otherStandardSelected = true
      form.otherStandard = certificate.certificateName
    }
    for (const answer of certificate.answers ?? []) {
      if (!answer.questionKey) continue
      const def = SPEC_QUESTIONS.find((q) => q.questionKey === answer.questionKey)
      if (!def) continue
      if (def.questionType === 'BOOLEAN') {
        const stored = normaliseYesNo(answer.answer)
        // An unanswered question stays unanswered; it used to be saved as a "no".
        if (stored) form.specAnswers[answer.questionKey] = stored
      } else if (answer.answer != null) {
        const normalized = normalizeLoadedSpecAnswer(answer.questionKey, answer.answer)
        if (normalized) form.specAnswers[answer.questionKey] = normalized
      }
    }
  }
  form.selectedStandards = [...new Set(form.selectedStandards)]

  form.documents = (app.documents ?? []).map((doc, index) => {
    const entry: ApplicationDocumentEntry = {
      localId: `loaded-${index}`,
      // The stored name carries the document's label, so a document comes back to the
      // slot that asked for it rather than into the extra pile. Requests saved before
      // the label travelled fall back to the type, then to the extra pile.
      slotId:
        slotFromStampedOriginalName(doc.originalName, doc.documentType) ??
        SLOT_FROM_DOCUMENT_TYPE[doc.documentType ?? 'OTHER'] ??
        'other',
      documentType: doc.documentType ?? 'OTHER',
      fileUrl: doc.fileUrl ?? '',
      filePath: '',
      fileName: doc.fileName ?? '',
      originalName: doc.originalName ?? doc.fileName ?? '',
      mimeType: doc.mimeType ?? '',
      fileSize: doc.fileSize ?? 0,
      uploadedAt: doc.uploadedAt ?? '',
    }
    return entry
  })

  return applyApplicationLocalExtras(app.id, form)
}
