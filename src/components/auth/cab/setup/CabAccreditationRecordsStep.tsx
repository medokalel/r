import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { FormLabel, TextField } from '@/components/ui'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { DatePicker } from '@/components/ui/DatePicker'
import {
  SetupFileInput,
  SetupNote,
  SetupSection,
} from '@/components/auth/cab/setup/CabSetupPrimitives'
import {
  ACCREDITATION_BODY_OPTIONS,
  ACCREDITATION_RECORD_STATUS_OPTIONS,
  getAccreditationStandardOptions,
} from '@/lib/api/cabSetupApi'
import {
  createAccreditationRecord,
  ensureAccreditationRecords,
  getAccreditationRecordMissingFields,
  getDefaultAccreditationRecordStatus,
  isAccreditationRecordComplete,
  isAccreditationRecordsStepComplete,
  isApplicantRecord,
  requiresAccreditationRecords,
  type AccreditationRecordMissingField,
  type CabAccreditationRecord,
} from '@/lib/cabSetupForm'
import { cn } from '@/lib/utils'
import { SetupHelp, SetupTourStop } from '@/components/auth/cab/setup/SetupHelp'
import type { CabSetupStepProps } from '@/components/auth/cab/setup/types'

/** ISO `yyyy-mm-dd` <-> Date, so the draft stays JSON-safe. */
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

const MISSING_FIELD_LABEL_KEYS: Record<AccreditationRecordMissingField, string> = {
  body: 'cab.setup.accreditationRecords.body',
  bodyOther: 'cab.setup.accreditationRecords.bodyOther',
  standard: 'cab.setup.accreditationRecords.standard',
  status: 'cab.setup.accreditationRecords.status',
  applicationReference: 'cab.setup.accreditationRecords.applicationReference',
  number: 'cab.setup.accreditationRecords.number',
  issueDate: 'cab.setup.accreditationRecords.issueDate',
  expiryDate: 'cab.setup.accreditationRecords.expiryDate',
  expiryAfterIssue: 'cab.setup.accreditationRecords.expiryAfterIssue',
}

function RecordDateField({
  id,
  label,
  labelExtra,
  required,
  value,
  onChange,
}: {
  id: string
  label: string
  labelExtra?: ReactNode
  required?: boolean
  value: string
  onChange: (isoDate: string) => void
}) {
  return (
    <div id={id} className="space-y-2">
      <FormLabel htmlFor={id} required={required} labelExtra={labelExtra}>
        {label}
      </FormLabel>
      <DatePicker
        value={fromIsoDate(value)}
        onChange={(date) => onChange(toIsoDate(date))}
      />
    </div>
  )
}

export function CabAccreditationRecordsStep({ form, onPatchSetup }: CabSetupStepProps) {
  const { t } = useTranslation()
  const setup = form.cabSetup
  const { accreditationRecords: records, accreditationRecordCount } = setup
  const [activeIndex, setActiveIndex] = useState(0)
  const defaultRecordStatus = getDefaultAccreditationRecordStatus(setup)
  const recordsToValidate = records.slice(0, Math.max(accreditationRecordCount, 1))
  const stepComplete = isAccreditationRecordsStepComplete(setup)

  // Open with record cards ready — seeded on the status step, but guard if the user skipped that.
  useEffect(() => {
    if (records.length > 0 || !requiresAccreditationRecords(setup)) return
    onPatchSetup({
      accreditationRecords: ensureAccreditationRecords(accreditationRecordCount, [], defaultRecordStatus),
    })
  }, [records.length, accreditationRecordCount, setup, onPatchSetup, defaultRecordStatus])

  useEffect(() => {
    const onFocusField = (event: Event) => {
      const fieldId = (event as CustomEvent<{ fieldId?: string }>).detail?.fieldId
      if (!fieldId || !fieldId.startsWith('cab-setup-acc-')) return
      const idx = records.findIndex((record) => fieldId.endsWith(`-${record.id}`))
      if (idx >= 0) setActiveIndex(idx)
    }
    window.addEventListener('cab:focus-field', onFocusField)
    return () => window.removeEventListener('cab:focus-field', onFocusField)
  }, [records])

  const standardOptions = useMemo(
    () => getAccreditationStandardOptions(form.cabSetup.activities),
    [form.cabSetup.activities]
  )
  const statusOptions = useMemo(
    () =>
      ACCREDITATION_RECORD_STATUS_OPTIONS.map((option) => ({
        value: option.value,
        label: t(option.labelKey),
      })),
    [t]
  )

  // The status screen seeds the list; guard against an empty array anyway.
  const activeRecord = records[Math.min(activeIndex, Math.max(records.length - 1, 0))]

  const updateRecord = (id: string, fields: Partial<CabAccreditationRecord>) => {
    onPatchSetup({
      accreditationRecords: records.map((record) =>
        record.id === id ? { ...record, ...fields } : record
      ),
    })
  }

  const addRecord = () => {
    onPatchSetup({
      accreditationRecords: [...records, createAccreditationRecord(defaultRecordStatus)],
      accreditationRecordCount: records.length + 1,
    })
    setActiveIndex(records.length)
  }

  const removeRecord = (id: string) => {
    const next = records.filter((record) => record.id !== id)
    onPatchSetup({
      accreditationRecords: next,
      accreditationRecordCount: Math.max(next.length, 1),
    })
    setActiveIndex(0)
  }

  if (!activeRecord) {
    return (
      <div className="w-full space-y-6">
        <button
          type="button"
          onClick={addRecord}
          className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-primary/50 bg-[#f8faff] px-4 text-[13.5px] font-semibold leading-none text-primary transition-colors hover:border-primary hover:bg-primary-subtle"
        >
          {t('cab.setup.accreditationRecords.addAnother')}
        </button>
      </div>
    )
  }

  const isApplicant = isApplicantRecord(activeRecord)
  const datesInvalid =
    Boolean(activeRecord.issueDate && activeRecord.expiryDate) &&
    activeRecord.expiryDate <= activeRecord.issueDate

  return (
    <div className="flex w-full flex-col gap-5">
      <SetupTourStop id="tabs">
        <div className="flex flex-wrap items-center gap-2.5">
          {records.map((record, index) => {
            const isActive = index === activeIndex
            const incomplete =
              index < recordsToValidate.length && !isAccreditationRecordComplete(record)
            return (
              <button
                key={record.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                className={cn(
                  'inline-flex h-10 items-center gap-2 rounded-[var(--radius-sm)] border px-4 text-[14px] font-semibold leading-none transition-all',
                  isActive
                    ? 'border-primary bg-primary text-white shadow-sm'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-primary/40 hover:bg-primary-subtle hover:text-primary',
                  incomplete && !isActive && 'border-warning-400 text-warning-700'
                )}
              >
                <span>{t('cab.setup.accreditationRecords.recordTab', { index: index + 1 })}</span>
                {incomplete && (
                  <span
                    className={cn(
                      'size-1.5 shrink-0 rounded-full',
                      isActive ? 'bg-white/85' : 'bg-warning-500'
                    )}
                    aria-hidden
                  />
                )}
              </button>
            )
          })}
          <button
            type="button"
            onClick={addRecord}
            className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-primary/50 bg-[#f8faff] px-4 text-[13.5px] font-semibold leading-none text-primary transition-colors hover:border-primary hover:bg-primary-subtle"
          >
            {t('cab.setup.accreditationRecords.addAnother')}
          </button>
        </div>
      </SetupTourStop>

      <SetupSection
        title={t('cab.setup.accreditationRecords.recordTab', { index: activeIndex + 1 })}
        action={
          records.length > 1 ? (
            <button
              type="button"
              onClick={() => removeRecord(activeRecord.id)}
              className="rounded-[var(--radius-sm)] px-2 py-1 text-body-3-medium text-error-500 hover:bg-[#fef2f2]"
            >
              {t('common.delete')}
            </button>
          ) : null
        }
      >
        <div className="space-y-4">
          <SetupTourStop id="details">
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
              <SearchableSelect
                id={`cab-setup-acc-body-${activeRecord.id}`}
                label={t('cab.setup.accreditationRecords.body')}
                labelExtra={<SetupHelp field="accreditationRecords.body" />}
                required
                value={activeRecord.body}
                onChange={(body) => updateRecord(activeRecord.id, { body })}
                options={ACCREDITATION_BODY_OPTIONS}
                placeholder={t('cab.setup.accreditationRecords.bodyPlaceholder')}
                searchPlaceholder={t('common.search')}
              />
              <SearchableSelect
                id={`cab-setup-acc-standard-${activeRecord.id}`}
                label={t('cab.setup.accreditationRecords.standard')}
                labelExtra={<SetupHelp field="accreditationRecords.standard" />}
                required
                value={activeRecord.standard}
                onChange={(standard) => updateRecord(activeRecord.id, { standard })}
                options={standardOptions}
                placeholder={t('cab.setup.accreditationRecords.standardPlaceholder')}
                searchPlaceholder={t('common.search')}
              />
            </div>
          </SetupTourStop>

          {activeRecord.body === 'OTHER' && (
            <TextField
              id={`cab-setup-acc-body-other-${activeRecord.id}`}
              label={t('cab.setup.accreditationRecords.bodyOther')}
              labelExtra={<SetupHelp field="accreditationRecords.bodyOther" />}
              required
              type="text"
              value={activeRecord.bodyOther}
              placeholder={t('cab.setup.accreditationRecords.bodyOtherPlaceholder')}
              valueKind="text"
              onChange={(event) => updateRecord(activeRecord.id, { bodyOther: event.target.value })}
            />
          )}

          <SearchableSelect
            id={`cab-setup-acc-status-${activeRecord.id}`}
            label={t('cab.setup.accreditationRecords.status')}
            labelExtra={<SetupHelp field="accreditationRecords.status" />}
            required
            value={activeRecord.status}
            onChange={(status) => updateRecord(activeRecord.id, { status })}
            options={statusOptions}
            placeholder={t('cab.setup.accreditationRecords.statusPlaceholder')}
            searchPlaceholder={t('common.search')}
          />

          {isApplicant ? (
            <TextField
              id={`cab-setup-acc-application-${activeRecord.id}`}
              label={t('cab.setup.accreditationRecords.applicationReference')}
              labelExtra={<SetupHelp field="accreditationRecords.applicationReference" />}
              required
              type="text"
              value={activeRecord.applicationReference}
              placeholder={t('cab.setup.accreditationRecords.applicationReferencePlaceholder')}
              valueKind="mixed"
              onChange={(event) =>
                updateRecord(activeRecord.id, { applicationReference: event.target.value })
              }
            />
          ) : (
            <>
              <TextField
                id={`cab-setup-acc-number-${activeRecord.id}`}
                label={t('cab.setup.accreditationRecords.number')}
                labelExtra={<SetupHelp field="accreditationRecords.number" />}
                required
                type="text"
                value={activeRecord.number}
                placeholder={t('cab.setup.accreditationRecords.numberPlaceholder')}
                valueKind="mixed"
                onChange={(event) => updateRecord(activeRecord.id, { number: event.target.value })}
              />

              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                <RecordDateField
                  id={`cab-setup-acc-issue-${activeRecord.id}`}
                  label={t('cab.setup.accreditationRecords.issueDate')}
                  labelExtra={<SetupHelp field="accreditationRecords.issueDate" />}
                  required
                  value={activeRecord.issueDate}
                  onChange={(issueDate) => updateRecord(activeRecord.id, { issueDate })}
                />
                <RecordDateField
                  id={`cab-setup-acc-expiry-${activeRecord.id}`}
                  label={t('cab.setup.accreditationRecords.expiryDate')}
                  labelExtra={<SetupHelp field="accreditationRecords.expiryDate" />}
                  required
                  value={activeRecord.expiryDate}
                  onChange={(expiryDate) => updateRecord(activeRecord.id, { expiryDate })}
                />
              </div>

              {datesInvalid && (
                <p className="text-small-light text-error-500">
                  {t('cab.setup.accreditationRecords.expiryAfterIssue')}
                </p>
              )}
            </>
          )}

          <SetupTourStop id="file">
            <div className="space-y-2">
              <FormLabel labelExtra={<SetupHelp field="accreditationRecords.certificateFile" />}>{t('cab.setup.accreditationRecords.certificateFile')}</FormLabel>
              <SetupFileInput
                id={`cab-setup-acc-file-${activeRecord.id}`}
                fileName={activeRecord.fileName}
                onFileNameChange={(fileName) => updateRecord(activeRecord.id, { fileName })}
                selectLabel={t('cab.setup.accreditationRecords.uploadPdf')}
                changeLabel={t('common.changeFile')}
                removeLabel={t('common.delete')}
              />
            </div>
          </SetupTourStop>
        </div>
      </SetupSection>

      {!stepComplete && (
        <div className="rounded-[var(--radius-sm)] border border-warning-200 bg-[#fffbeb] px-4 py-3 text-[12px] text-warning-800">
          <p className="font-semibold">{t('cab.setup.accreditationRecords.incompleteRecordsHint')}</p>
          <ul className="mt-2 list-disc space-y-1 ps-5">
            {recordsToValidate.map((record, index) => {
              const missing = getAccreditationRecordMissingFields(record)
              if (missing.length === 0) return null
              const fields = missing.map((field) => t(MISSING_FIELD_LABEL_KEYS[field])).join(', ')
              return (
                <li key={record.id}>
                  {t('cab.setup.accreditationRecords.incompleteRecord', {
                    index: index + 1,
                    fields,
                  })}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <SetupNote>{t('cab.setup.accreditationRecords.applicantNote')}</SetupNote>
    </div>
  )
}
