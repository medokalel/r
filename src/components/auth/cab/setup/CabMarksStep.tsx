import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { FormLabel, TextField } from '@/components/ui'
import { DatePicker } from '@/components/ui/DatePicker'
import { MultiSelect } from '@/components/ui/MultiSelect'
import { OnboardingLogoUpload } from '@/components/auth/OnboardingLogoUpload'
import {
  SetupMarkUpload,
  SetupSection,
  SetupToggleRow,
} from '@/components/auth/cab/setup/CabSetupPrimitives'
import { ALLOWED_DOCUMENT_USE_OPTIONS } from '@/lib/api/cabSetupApi'
import { createRecordId, hasUploadedMarkFile } from '@/lib/cabSetupForm'
import { SetupHelp, SetupTourStop } from '@/components/auth/cab/setup/SetupHelp'
import type { CabSetupStepProps } from '@/components/auth/cab/setup/types'

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function fromIsoDate(value: string): Date | undefined {
  if (!value) return undefined
  const parsed = new Date(`${value}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed
}

export function CabMarksStep({ form, onPatch, onPatchSetup }: CabSetupStepProps) {
  const { t } = useTranslation()
  const setup = form.cabSetup
  const hasMarkFile = hasUploadedMarkFile(setup, form.logoUrl)

  const documentUseOptions = useMemo(
    () =>
      ALLOWED_DOCUMENT_USE_OPTIONS.map((option) => ({
        value: option.value,
        label: t(option.labelKey),
      })),
    [t]
  )

  /** Marks inherit the record they are governed by, so surface that link as a caption. */
  const accreditationCaption = useMemo(() => {
    const record = setup.accreditationRecords.find((item) => item.body)
    if (!record) return t('cab.setup.marks.accreditationMarkUnlinked')
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {t('cab.setup.marks.linkedToLabel')}
        <span
          dir="ltr"
          className="rounded-full bg-primary-subtle px-2 py-0.5 text-[11px] font-bold text-[var(--cab-primary)]"
        >
          {record.number.trim() ? `${record.body} · ${record.number}` : record.body}
        </span>
      </span>
    )
  }, [setup.accreditationRecords, t])

  return (
    <div className="w-full space-y-6">

      <SetupTourStop id="logo">
        <SetupSection title={t('cab.setup.marks.cabLogo')} help={<SetupHelp field="marks.cabLogo" />}>
          <p className="mb-3 text-[12px] text-[var(--cab-muted)]">{t('cab.setup.marks.cabLogoCaption')}</p>
          <OnboardingLogoUpload
            target="cab"
            logoUrl={form.logoUrl}
            onLogoUrlChange={(logoUrl) => onPatch({ logoUrl })}
          />
        </SetupSection>
      </SetupTourStop>

      <SetupTourStop id="certificateMarks">
        <SetupSection title={t('cab.setup.marks.certificateMarks', 'Certificate marks')} help={<SetupHelp field="marks.certificateMarks" />}>
          <p className="mb-3 text-[12px] text-[var(--cab-muted)]">
            {t('cab.setup.marks.certificateMarksHint', 'Upload the logos (for example IAF, your accreditation body, your certification mark) you can print on certificates. They appear in "Configure authorized marks" when you prepare a certificate.')}
          </p>
          <div className="space-y-4">
            {setup.certificateMarks.map((entry, index) => {
              const patchEntry = (patch: Partial<typeof entry>) =>
                onPatchSetup({ certificateMarks: setup.certificateMarks.map((item, i) => (i === index ? { ...item, ...patch } : item)) })
              return (
                <div key={entry.id} className="grid grid-cols-1 items-start gap-4 rounded-[10px] border border-[#ececec] p-4 sm:grid-cols-[1fr_auto]">
                  <div className="space-y-3">
                    <TextField
                      id={`cab-setup-certificate-mark-${index}`}
                      label={t('cab.setup.marks.certificateMarkName', 'Mark name')}
                      labelExtra={<SetupHelp field="marks.certificateMarkName" />}
                      type="text"
                      value={entry.name}
                      placeholder={t('cab.setup.marks.certificateMarkNamePlaceholder', 'e.g. IAF')}
                      valueKind="mixed"
                      onChange={(event) => patchEntry({ name: event.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => onPatchSetup({ certificateMarks: setup.certificateMarks.filter((_, i) => i !== index) })}
                      className="text-[12px] font-semibold text-error-600 hover:underline"
                    >
                      {t('common.delete')}
                    </button>
                  </div>
                  <SetupMarkUpload
                    id={`cab-setup-certificate-mark-file-${index}`}
                    label={t('cab.setup.marks.certificateMarkLogo', 'Logo')}
                    help={<SetupHelp field="marks.certificateMarkLogo" />}
                    caption=""
                    imageUrl={entry.url}
                    onImageUrlChange={(url) => patchEntry({ url })}
                    uploadLabel={t('cab.setup.marks.upload')}
                    removeLabel={t('common.delete')}
                  />
                </div>
              )
            })}
            <button
              type="button"
              onClick={() => onPatchSetup({ certificateMarks: [...setup.certificateMarks, { id: createRecordId('mark'), name: '', url: null }] })}
              className="rounded-[8px] border border-[#e2e2e2] bg-white px-4 py-2 text-[13px] font-semibold text-primary hover:bg-neutral-50"
            >
              + {t('cab.setup.marks.addCertificateMark', 'Add a mark')}
            </button>
          </div>
        </SetupSection>
      </SetupTourStop>

      <SetupTourStop id="accreditation">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <SetupMarkUpload
            id="cab-setup-accreditation-mark"
            label={t('cab.setup.marks.accreditationMark')}
            help={<SetupHelp field="marks.accreditationMark" />}
            caption={accreditationCaption}
            imageUrl={setup.accreditationMarkUrl}
            onImageUrlChange={(accreditationMarkUrl) => onPatchSetup({ accreditationMarkUrl })}
            uploadLabel={t('cab.setup.marks.upload')}
            removeLabel={t('common.delete')}
          />
          <SetupMarkUpload
            id="cab-setup-scheme-mark"
            label={t('cab.setup.marks.schemeMark')}
            help={<SetupHelp field="marks.schemeMark" />}
            caption={t('cab.setup.marks.schemeMarkCaption')}
            imageUrl={setup.schemeMarkUrl}
            onImageUrlChange={(schemeMarkUrl) => onPatchSetup({ schemeMarkUrl })}
            uploadLabel={t('cab.setup.marks.upload')}
            removeLabel={t('common.delete')}
          />
        </div>
      </SetupTourStop>

      <div className="grid grid-cols-1 items-end gap-8 sm:grid-cols-3">
        <TextField
          id="cab-setup-mark-reference"
          label={t('cab.setup.marks.markReference')}
          labelExtra={<SetupHelp field="marks.markReference" />}
          type="text"
          value={setup.markReference}
          placeholder={t('cab.setup.marks.markReferencePlaceholder')}
          valueKind="mixed"
          onChange={(event) => onPatchSetup({ markReference: event.target.value })}
        />
        <div className="space-y-2">
          <FormLabel htmlFor="cab-setup-mark-valid-from" labelExtra={<SetupHelp field="marks.validFrom" />}>{t('cab.setup.marks.validFrom')}</FormLabel>
          <DatePicker
            value={fromIsoDate(setup.markValidFrom)}
            onChange={(date) => onPatchSetup({ markValidFrom: toIsoDate(date) })}
          />
        </div>
        <div id="cab-setup-mark-valid-until" className="space-y-2">
          <FormLabel htmlFor="cab-setup-mark-valid-until" labelExtra={<SetupHelp field="marks.validUntil" />}>{t('cab.setup.marks.validUntil')}</FormLabel>
          <DatePicker
            value={fromIsoDate(setup.markValidUntil)}
            onChange={(date) => onPatchSetup({ markValidUntil: toIsoDate(date) })}
          />
          {setup.markValidFrom && setup.markValidUntil && setup.markValidUntil <= setup.markValidFrom && (
            <p className="text-small-light text-error-500">{t('validation.untilAfterFrom')}</p>
          )}
        </div>
      </div>

      <SetupTourStop id="use">
        <div id="cab-setup-document-use" className="space-y-2">
          <FormLabel required={hasMarkFile} labelExtra={<SetupHelp field="marks.allowedUse" />}>{t('cab.setup.marks.allowedUse')}</FormLabel>
          <p className="text-[12px] text-[var(--cab-muted)]">{t('cab.setup.marks.allowedUseHint')}</p>
          <MultiSelect
            tags={setup.allowedDocumentUse}
            options={documentUseOptions}
            onChange={(allowedDocumentUse) => onPatchSetup({ allowedDocumentUse })}
            searchable
            placeholder={t('cab.setup.marks.allowedUsePlaceholder')}
            searchPlaceholder={t('common.search')}
          />
        </div>
      </SetupTourStop>

      <SetupSection title={t('cab.setup.marks.usageRules')}>
        <SetupToggleRow
          label={t('cab.setup.marks.applyOnlyToAccredited')}
          help={<SetupHelp field="marks.applyOnlyToAccredited" />}
          checked={setup.applyMarkOnlyToAccredited}
          onChange={(applyMarkOnlyToAccredited) => onPatchSetup({ applyMarkOnlyToAccredited })}
        />
        <SetupToggleRow
          label={t('cab.setup.marks.blockAfterExpiry')}
          help={<SetupHelp field="marks.blockAfterExpiry" />}
          checked={setup.blockMarkAfterExpiry}
          onChange={(blockMarkAfterExpiry) => onPatchSetup({ blockMarkAfterExpiry })}
        />
      </SetupSection>
    </div>
  )
}
