import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export interface MissingField {
  id: string
  label: string
}

export interface ValidationSummaryProps {
  fields: MissingField[]
  onGoTo: (fieldId: string) => void
  onClose?: () => void
  title?: string
  subtitle?: string
  actionLabel?: string
  className?: string
}

export function ValidationSummary({
  fields,
  onGoTo,
  onClose,
  title,
  subtitle,
  actionLabel,
  className,
}: ValidationSummaryProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()

  if (fields.length === 0) return null

  const isAr = (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('ar')
  const isMulti = fields.length > 1
  const resolvedTitle =
    title ??
    t('validation.missing.title', {
      defaultValue: isAr ? 'هناك معلومات مطلوبة ناقصة' : 'Some required information is missing',
    })
  const resolvedSubtitle =
    subtitle ??
    (isMulti
      ? t('validation.missing.pickField', {
          defaultValue: isAr ? 'اضغط على أي حقل للانتقال إليه:' : 'Select a field to go to it:',
        })
      : t('validation.missing.completeField', {
          defaultValue: isAr ? 'أكمل الحقل التالي للمتابعة:' : 'Complete this field to continue:',
        }))
  const resolvedActionLabel =
    actionLabel ??
    (isMulti
      ? t('validation.missing.goFirst', {
          defaultValue: isAr ? 'اذهب إلى أول حقل ناقص' : 'Go to first missing field',
        })
      : t('validation.missing.goField', {
          defaultValue: isAr ? 'اذهب إلى الحقل' : 'Go to field',
        }))

  return (
    <div
      role="alert"
      aria-labelledby={titleId}
      className={cn(
        'w-full max-w-[460px] rounded-[16px] border border-[#dfe3ec] bg-white p-4 shadow-[0_14px_36px_rgba(16,24,40,0.16),0_4px_12px_rgba(16,24,40,0.08)]',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-error-50 text-error-600"
          aria-hidden
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5M12 16.5v.01" strokeLinecap="round" />
          </svg>
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p id={titleId} className="text-[15px] font-bold leading-[1.4] text-neutral-900">
              {resolvedTitle}
            </p>
            {isMulti && (
              <span className="inline-flex items-center justify-center rounded-[4px] bg-error-50 px-1.5 text-[12px] font-bold leading-5 text-error-600 tabular-nums">
                {fields.length}
              </span>
            )}
          </div>
          {resolvedSubtitle && (
            <p className="mt-1 whitespace-pre-line text-[13px] leading-[1.5] text-neutral-700">
              {resolvedSubtitle}
            </p>
          )}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-900"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      <div className="mb-3.5 mt-3 flex flex-wrap gap-2 ps-12">
        {fields.map((field, index) => (
          <button
            key={`${field.id}-${index}`}
            type="button"
            onClick={() => onGoTo(field.id)}
            className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-[8px] border border-[#d9dde6] bg-white px-3 text-start text-[13px] font-medium text-neutral-900 transition-colors hover:border-primary hover:bg-primary-subtle/40 hover:text-primary"
          >
            <span className="size-1.5 shrink-0 rounded-full bg-error-500" aria-hidden />
            <span className="truncate">{field.label}</span>
          </button>
        ))}
      </div>

      <div className="ps-12">
        <button
          type="button"
          onClick={() => onGoTo(fields[0].id)}
          className="inline-flex min-h-9 items-center gap-2 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          <span>{resolvedActionLabel}</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="size-4 shrink-0 rtl:-scale-x-100"
            aria-hidden
          >
            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}
