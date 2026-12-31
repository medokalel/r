/** Every question of an application with the answer the client gave, in the words of the form. */
import type { TFunction } from 'i18next'
import type { ApplicationDocument, ApplicationResponse } from '@/lib/api/certificationApplicationApi'
import { FSMS_CATEGORIES_LIST } from '@/lib/api/fsmsDurationApi'
import { documentLabel, documentName, formatFileSize } from '@/lib/applicationReviewFields'
import { localizedCountry } from '@/lib/countries'
import { SLOT_BY_DOCUMENT_TYPE, slotFromStampedOriginalName } from '@/lib/documentSlots'
import type { DocumentSection } from '@/lib/export/exportDocument'
import { resolveIafCodeSectorName } from '@/lib/iafCodes'
import { isoDay } from '@/lib/timeZone'
import { FIELD_LABELS } from '@/components/dashboard/entityData/applicationFieldErrors'
import { displaySpecAnswer } from '@/components/dashboard/entityData/applicationSampleFill'
import { SPEC_QUESTIONS } from '@/components/dashboard/entityData/applicationTypes'
import {
  formatFsmsHierarchyLabel,
  getSelectOptionsForQuestion,
} from '@/components/dashboard/entityData/specQuestionOptions'

const FORM = 'accreditation.form'
const FIELDS = 'accreditation.entityData.fields'
const SECTIONS = 'accreditation.entityData.sections'
const DOCUMENTS = 'accreditation.entityData.documents'

const NATURE_LABELS: Record<string, string> = {
  GOVERNMENT: `${FORM}.governmentSector`,
  PRIVATE: `${FORM}.privateSector`,
  THIRD_PARTY: `${FORM}.thirdParty`,
}

const locale = (lang: string) => (lang.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB')

/** Keeps an English address or phone number in its own order inside an Arabic page, and the other way round. */
const isolate = (text: string) => `\u2068${text}\u2069`

/** One saved answer as words in the reader's language; '' when nothing was answered. */
export function answerText(key: string, value: unknown, t: TFunction, lang: string): string {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'boolean') return t(value ? 'common.yes' : 'common.no')
  if (Array.isArray(value)) {
    return value.map((item) => answerText(key, typeof item === 'object' && item ? (item as { name?: string }).name : item, t, lang)).filter(Boolean).join(', ')
  }
  const text = String(value)
  if (/^systemLanguages?$/.test(key) && /^[a-z]{2,3}$/i.test(text)) return new Intl.DisplayNames(lang, { type: 'language' }).of(text.toLowerCase()) ?? text
  if (key === 'country') return localizedCountry(text, lang.startsWith('ar') ? 'ar' : 'en')
  if (key === 'organizationNature' && NATURE_LABELS[text]) return t(NATURE_LABELS[text])
  if (key === 'economicActivity') {
    return text.split(', ').map((code) => {
      const sector = /^IAF_\d+$/.test(code) && resolveIafCodeSectorName(code, lang)
      return sector ? `${code.replace('_', ' ')} · ${sector}` : code
    }).join(', ')
  }
  if (/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(text)) return new Date(`${isoDay(text)}T00:00:00`).toLocaleDateString(locale(lang))
  return text
}

function specAnswerText(questionKey: string, value: unknown, t: TFunction, lang: string): string {
  const answer = displaySpecAnswer(questionKey, value)
  if (typeof answer !== 'string') return answerText('', answer, t, lang)
  const isAr = lang.startsWith('ar')
  const options = getSelectOptionsForQuestion(questionKey)
  const word = (part: string) => {
    if (questionKey === 'iso22000.foodCategoriesScope' && FSMS_CATEGORIES_LIST.some((item) => item.code === part)) return formatFsmsHierarchyLabel(part, isAr)
    const option = options.find((item) => item.value === part)
    return option ? (isAr ? option.ar : option.en) : part
  }
  return word(answer) !== answer ? word(answer) : answer.split(', ').map(word).join(', ')
}

function documentTitle(doc: ApplicationDocument, t: TFunction): string {
  const slot = slotFromStampedOriginalName(doc.originalName, doc.documentType) ?? SLOT_BY_DOCUMENT_TYPE[doc.documentType ?? 'OTHER'] ?? 'other'
  if (slot === 'other') return t(`${DOCUMENTS}.otherTitle`)
  if (slot === 'consultantCv') return t(`${FIELDS}.consulting.consultantCvUpload`)
  return t(`${DOCUMENTS}.items.${slot === 'commercialRegister' ? 'commercialRegistry' : slot}`, { defaultValue: documentLabel(doc) })
}

const BRANCH_FIELDS = [
  'address', 'employees', 'employeesInScope', 'shifts', 'workingHours', 'weeklyHoliday', 'productionLines', 'phase1ExpectedDate',
  'integratedSystem', 'centralManagement', 'activities', 'products', 'technicalCommunication',
] as const

/** The whole application as sections of a document: each step's questions and answers, then the files. */
export function applicationAnswerSections(app: ApplicationResponse, t: TFunction, lang: string): DocumentSection[] {
  const columns = [
    { label: t('cab.applications.review.flow.fields.question') },
    { label: t('cab.applications.review.flow.fields.answer') },
  ]
  const section = (title: string, rows: string[][]): DocumentSection[] => {
    const answered = rows.filter(([, answer]) => answer).map(([question, answer]) => [question, isolate(answer)])
    return answered.length ? [{ title, table: { columns, rows: answered } }] : []
  }
  /** The answers of one saved part, in the order of the form. */
  const answers = (part: 'legalInfo' | 'operationalInfo' | 'consultantInfo' | 'declarationInfo') => {
    const saved = { ...(app[part] as Record<string, unknown> | null | undefined) }
    delete saved.commercialRegisterFile // listed with the documents
    // older names of an answer that is saved more exactly beside it
    if (saved.systemLanguages) delete saved.systemLanguage
    if (saved.qualificationRating) delete saved.qualificationRate
    if (saved.recommendationRating) delete saved.recommendationRate
    return Object.entries(FIELD_LABELS).flatMap(([path, label]) => {
      const [owner, key] = path.split('.')
      if (owner !== part) return []
      return [[t(key === 'previousCertificates' ? `${FIELDS}.readiness.otherSpecification` : label), answerText(key, saved[key], t, lang)]]
    })
  }

  const branches = app.branches ?? []
  // "no branches" is saved as one row with this name that only carries the head count
  const solo = branches.length === 1 && branches[0].branchName === 'No Branch' ? branches[0] : null
  const label = (key: string) => t(FIELD_LABELS[key])

  return [
    ...section(t(`${SECTIONS}.legalIdentity`), answers('legalInfo')),
    ...section(t(`${SECTIONS}.scopeOfActivity`), [
      ...answers('operationalInfo'),
      ...(branches.length ? [[label('hasBranches'), t(solo ? 'common.no' : 'common.yes')]] : []),
      ...(solo ? [[label('totalEmployees'), String(solo.employees ?? '')], [label('employeesInScope'), String(solo.employeesInScope ?? '')]] : []),
    ]),
    ...(solo ? [] : branches).flatMap((branch, index) =>
      section(
        [t(`${FIELDS}.scope.branchNumber`, { number: index + 1 }), branch.branchName].filter(Boolean).join(' — '),
        BRANCH_FIELDS.map((key) => [label(key), answerText(key, branch[key], t, lang)]),
      )),
    ...section(t(`${SECTIONS}.consultingReadiness`), answers('consultantInfo')),
    ...(app.certificates ?? []).flatMap((certificate) =>
      section(
        `${t(`${SECTIONS}.specificationQuestions`)} — ${(certificate.certificateName || certificate.certificateCode || '').replace(/_/g, ' ')}`,
        (certificate.answers ?? []).map((item) => {
          const question = SPEC_QUESTIONS.find((def) => def.questionKey === item.questionKey)
          return [
            question ? t(`${FIELDS}.spec.${question.labelKey}`) : item.questionLabel ?? item.questionKey ?? '',
            specAnswerText(item.questionKey ?? '', item.answer, t, lang),
          ]
        }),
      )),
    ...section(t(`${SECTIONS}.legalDeclarations`), answers('declarationInfo')),
    {
      title: `${t('cab.applications.review.flow.sections.documents')} (${app.documents?.length ?? 0})`,
      ...(app.documents?.length
        ? {
            table: {
              columns: ['document', 'fileName', 'fileSize', 'uploadedAt'].map((key) => ({ label: t(`${DOCUMENTS}.report.${key}`) })),
              rows: app.documents.map((doc) => [
                documentTitle(doc, t),
                isolate(documentName(doc)),
                isolate(formatFileSize(doc.fileSize)),
                doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleString(locale(lang), { dateStyle: 'short', timeStyle: 'short' }) : '—',
              ]),
            },
          }
        : { paragraphs: [t(`${DOCUMENTS}.report.none`)] }),
    },
  ]
}
