import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FormField,
  FormLabel,
  FormSection,
  MultiSelect,
  RadioGroup,
  SearchableSelect,
  SelectField,
  Textarea,
  TextField,
} from '@/components/ui'
import { FSMS_CATEGORIES_LIST } from '@/lib/api/fsmsDurationApi'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { SectionHeading } from '@/components/dashboard/SectionHeading'
import { DatePicker } from '@/components/ui/DatePicker'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import {
  SPEC_QUESTIONS,
  isSpecQuestionVisible,
  type SpecQuestionDef,
} from '@/components/dashboard/entityData/applicationTypes'
import {
  FSMS_MAIN_CLUSTERS,
  MD9_TECHNICAL_AREAS,
  formatFsmsHierarchyLabel,
  getIafSingleSelectOptions,
  getSelectOptionsForQuestion,
  parseFamilyTechnicalAreas,
  parseSoaValue,
  resolveDeviceFamilyCount,
  serializeFamilyTechnicalAreas,
  serializeSoaValue,
} from '@/components/dashboard/entityData/specQuestionOptions'
import type { StandardKey } from '@/components/dashboard/entityData/fieldTypes'

/** Display order and section titles of the question groups. */
const SECTION_ORDER: { standard: string; title: string }[] = [
  { standard: 'iso9001', title: 'ISO 9001:2015' },
  { standard: 'iso14001', title: 'ISO 14001:2015' },
  { standard: 'iso45001', title: 'ISO 45001:2018' },
  { standard: 'iso50001', title: 'ISO 50001:2018' },
  { standard: 'iso22000', title: 'ISO 22000:2018' },
  { standard: 'iso22301', title: 'ISO 22301:2019' },
  { standard: 'iso27001', title: 'ISO/IEC 27001:2022' },
  { standard: 'iso13485', title: 'ISO 13485:2016' },
]

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseLocalIsoDate(iso: string): Date | undefined {
  // Only a bare day is local; a full timestamp must go through Date or it lands on the day before
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) {
    const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    return Number.isNaN(parsed.getTime()) ? undefined : parsed
  }
  const fallback = iso ? new Date(iso) : undefined
  return fallback && !Number.isNaN(fallback.getTime()) ? fallback : undefined
}

function FsmsCategorySubcategoryField({
  label,
  raw,
  isAr,
  onChange,
}: {
  label: string
  raw: string
  isAr: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const [clusterFilter, setClusterFilter] = useState<string>('ALL')

  const validCodes = new Set(FSMS_CATEGORIES_LIST.map((c) => c.code))
  const selectedCodes = raw
    .split(/[,\s;/]+/)
    .map((s) => s.trim().toUpperCase())
    .filter((code) => validCodes.has(code))

  const clusterOptions = [
    { value: 'ALL', label: t('accreditation.entityData.fields.spec.ui.allFoodClusters') },
    ...Object.entries(FSMS_MAIN_CLUSTERS).map(([key, names]) => ({
      value: key,
      label: isAr ? names.ar : names.en,
    })),
  ]

  const multiOptions = FSMS_CATEGORIES_LIST.filter(
    (c) => clusterFilter === 'ALL' || c.cluster === clusterFilter || selectedCodes.includes(c.code),
  ).map((c) => ({
    value: c.code,
    label: formatFsmsHierarchyLabel(c.code, isAr),
    searchText: `${c.code} ${c.nameEn} ${c.nameAr}`,
  }))

  return (
    <FormField label={label} required variant="question" className="lg:col-span-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          value={clusterFilter}
          onChange={setClusterFilter}
          options={clusterOptions}
          placeholder={t('accreditation.entityData.fields.spec.ui.filterByMainCategory')}
        />
        <div className="sm:col-span-2">
          <MultiSelect
            tags={selectedCodes}
            options={multiOptions}
            onChange={(nextCodes) => onChange(nextCodes.join(', '))}
            placeholder={t('accreditation.entityData.fields.spec.ui.multiSelectPlaceholder')}
            searchable
            searchPlaceholder={t('common.search')}
          />
        </div>
      </div>
    </FormField>
  )
}

function SpecQuestionField({ question }: { question: SpecQuestionDef }) {
  const { t, i18n } = useTranslation()
  const { form, setSpecAnswer } = useApplicationForm()
  const isAr = i18n.language.startsWith('ar')

  const label = t(`accreditation.entityData.fields.spec.${question.labelKey}`)
  const raw = form.specAnswers[question.questionKey] ?? ''

  if (
    question.widget === 'FSMS_CATEGORY_SUBCATEGORY' ||
    question.questionKey === 'iso22000.foodCategoriesScope'
  ) {
    return (
      <FsmsCategorySubcategoryField
        label={label}
        raw={raw}
        isAr={isAr}
        onChange={(val) => setSpecAnswer(question.questionKey, val)}
      />
    )
  }

  if (question.widget === 'IAF_SELECT') {
    return (
      <FormField label={label} required variant="question" className="lg:col-span-2">
        <SearchableSelect
          value={raw}
          onChange={(v) => setSpecAnswer(question.questionKey, v)}
          options={getIafSingleSelectOptions(isAr)}
          placeholder={t('accreditation.entityData.fields.spec.ui.selectPlaceholder')}
          searchPlaceholder={t('common.search')}
        />
      </FormField>
    )
  }

  if (question.widget === 'SELECT') {
    const options = getSelectOptionsForQuestion(question.questionKey).map((opt) => ({
      value: opt.value,
      label: isAr ? opt.ar : opt.en,
    }))
    return (
      <FormField label={label} required variant="question">
        <SelectField
          value={raw}
          onChange={(v) => setSpecAnswer(question.questionKey, v)}
          options={options}
          placeholder={t('accreditation.entityData.fields.spec.ui.selectPlaceholder')}
        />
      </FormField>
    )
  }

  if (question.widget === 'MULTI_SELECT') {
    const optionDefs = getSelectOptionsForQuestion(question.questionKey)
    const validSet = new Set(optionDefs.map((o) => o.value))
    const selectedValues = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => validSet.has(s))

    return (
      <FormField label={label} required variant="question" className="lg:col-span-2">
        <MultiSelect
          tags={selectedValues}
          options={optionDefs.map((opt) => ({
            value: opt.value,
            label: isAr ? opt.ar : opt.en,
            searchText: `${opt.en} ${opt.ar}`,
          }))}
          onChange={(nextValues) => setSpecAnswer(question.questionKey, nextValues.join(', '))}
          placeholder={t('accreditation.entityData.fields.spec.ui.multiSelectPlaceholder')}
          searchable={false}
        />
      </FormField>
    )
  }

  if (question.widget === 'TEXT_AND_DATE') {
    const { version, dateIso } = parseSoaValue(raw)
    const dateVal = parseLocalIsoDate(dateIso)
    return (
      <FormField label={label} required variant="question" className="lg:col-span-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <FormLabel variant="compact">
              {t('accreditation.entityData.fields.spec.ui.soaVersionLabel')}
            </FormLabel>
            <TextField
              value={version}
              placeholder={t('accreditation.entityData.fields.spec.ui.soaVersionPlaceholder')}
              onChange={(e) =>
                setSpecAnswer(question.questionKey, serializeSoaValue(e.target.value, dateIso))
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <FormLabel variant="compact">
              {t('accreditation.entityData.fields.spec.ui.soaDateLabel')}
            </FormLabel>
            <DatePicker
              value={dateVal}
              onChange={(next) =>
                setSpecAnswer(
                  question.questionKey,
                  serializeSoaValue(version, toLocalIsoDate(next)),
                )
              }
              placeholder=""
            />
          </div>
        </div>
      </FormField>
    )
  }

  if (question.widget === 'MD9_FAMILY_TECHNICAL_AREAS') {
    const familyCount = resolveDeviceFamilyCount(form.specAnswers)
    const selections = parseFamilyTechnicalAreas(raw, familyCount)
    const techAreaOptions = MD9_TECHNICAL_AREAS.map((opt) => ({
      value: opt.value,
      label: isAr ? opt.ar : opt.en,
    }))

    return (
      <FormField label={label} required variant="question" className="lg:col-span-2">
        <div className="grid gap-3 sm:grid-cols-2">
          {selections.map((selectedArea, idx) => (
            <SelectField
              key={`device-family-${idx + 1}`}
              label={t('accreditation.entityData.fields.spec.ui.deviceFamilyLabel', {
                index: idx + 1,
              })}
              labelVariant="compact"
              value={selectedArea}
              placeholder={t('accreditation.entityData.fields.spec.ui.selectPlaceholder')}
              options={techAreaOptions}
              onChange={(nextArea) => {
                const next = [...selections]
                next[idx] = nextArea
                setSpecAnswer(question.questionKey, serializeFamilyTechnicalAreas(next))
              }}
            />
          ))}
        </div>
      </FormField>
    )
  }

  if (question.questionType === 'BOOLEAN') {
    const yesNoOptions = [
      { value: 'yes', label: t('accreditation.form.yes') },
      { value: 'no', label: t('accreditation.form.no') },
    ]
    return (
      <FormField label={label} required variant="question">
        <RadioGroup
          name={question.questionKey}
          value={raw}
          onChange={(v) => setSpecAnswer(question.questionKey, v)}
          options={yesNoOptions}
        />
      </FormField>
    )
  }

  if (question.questionType === 'DATE') {
    const value = parseLocalIsoDate(raw)
    return (
      <FormField label={label} required variant="question">
        <DatePicker
          value={value}
          onChange={(next) => setSpecAnswer(question.questionKey, toLocalIsoDate(next))}
          placeholder=""
        />
      </FormField>
    )
  }

  if (question.questionType === 'NUMBER') {
    return (
      <FormField label={label} required variant="question">
        <TextField
          type="number"
          min={0}
          value={raw}
          onChange={(e) => setSpecAnswer(question.questionKey, e.target.value)}
        />
      </FormField>
    )
  }

  return (
    <FormField label={label} required variant="question" className="lg:col-span-2">
      <Textarea
        value={raw}
        onChange={(e) => setSpecAnswer(question.questionKey, e.target.value)}
      />
    </FormField>
  )
}

export function SpecificationQuestionsStep() {
  const { t } = useTranslation()
  const { form } = useApplicationForm()

  // Only the question groups of the certificates picked in "Required Standard
  // Specification" are shown
  const sections = SECTION_ORDER.filter(({ standard }) =>
    form.selectedStandards.includes(standard as StandardKey)
  )
    .map(({ standard, title }) => ({
      title,
      questions: SPEC_QUESTIONS.filter(
        (question) =>
          question.certificateCode === standard.toUpperCase() &&
          isSpecQuestionVisible(question, form.specAnswers)
      ),
    }))
    .filter((section) => section.questions.length > 0)

  return (
    <DashboardTourStep stepId="specification-questions">
      <div className="flex-1 space-y-5">
        {sections.length === 0 && (
          <p className="rounded-[var(--radius-sm)] bg-neutral-50 p-5 text-body-2 text-neutral-600">
            {t('accreditation.entityData.fields.spec.noQuestions')}
          </p>
        )}

        {sections.map((section) => (
          <div key={section.title} className="space-y-5">
            <SectionHeading title={section.title} />
            <FormSection>
              <div className="grid gap-5 lg:grid-cols-2">
                {section.questions.map((question) => (
                  <SpecQuestionField key={question.questionKey} question={question} />
                ))}
              </div>
            </FormSection>
          </div>
        ))}
      </div>
    </DashboardTourStep>
  )
}