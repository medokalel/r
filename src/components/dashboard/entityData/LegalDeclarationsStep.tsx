import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FormField,
  FormSection,
  RequiredMark,
  TextField,
  fieldBodyTextClassName,
  fieldLabelClassName,
} from '@/components/ui'
import { AppIcon, SuccessCircleIcon, UploadOutlineIcon } from '@/components/icons'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { SectionHeading } from '@/components/dashboard/SectionHeading'
import { Checkbox } from '@/components/ui/Checkbox'
import { DatePicker } from '@/components/ui/DatePicker'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import { cn } from '@/lib/utils'
import { isFieldRequired } from '@/components/dashboard/entityData/applicationFieldRules'

const AR_BOLD_PHRASES = ['اسم الجهة', 'اسم المواصفة', 'جهة المنح']
const SIGNATURE_MAX_BYTES = 2 * 1024 * 1024
const TYPED_SIGNATURE_FONT = "'Brush Script MT', 'Segoe Script', 'Snell Roundhand', cursive"

type SignatureMode = 'draw' | 'type' | 'upload'

function boldPlaceholders(text: string, replacements: Record<string, string>) {
  return text
    .split(new RegExp(`(\\[.*?\\]|${AR_BOLD_PHRASES.join('|')})`, 'g'))
    .map((part, i) =>
      /^\[.*\]$/.test(part) || AR_BOLD_PHRASES.includes(part) ? (
        <span key={i} className="font-semibold">
          {replacements[part] || part}
        </span>
      ) : (
        part
      )
    )
}

function DeclarationSignaturePad({
  signatureValue,
  signatoryName,
  required,
  onChange,
}: {
  signatureValue: string
  signatoryName: string
  required: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const initialMode: SignatureMode = signatureValue.startsWith('typed:')
    ? 'type'
    : signatureValue.startsWith('upload:')
      ? 'upload'
      : 'draw'
  const [mode, setMode] = useState<SignatureMode>(initialMode)
  const [uploadError, setUploadError] = useState('')
  const [draftSignature, setDraftSignature] = useState<string>(signatureValue)
  const [confirmed, setConfirmed] = useState<boolean>(Boolean(signatureValue))
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const drawingRef = useRef(false)
  const [hasDrawn, setHasDrawn] = useState(false)

  // Hydrate signature state when form loads asynchronously on page refresh
  useEffect(() => {
    if (drawingRef.current) return
    setDraftSignature(signatureValue)
    setConfirmed(Boolean(signatureValue))
    if (signatureValue) {
      const canvas = canvasRef.current
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
      setHasDrawn(false)
      if (signatureValue.startsWith('typed:')) setMode('type')
      else if (signatureValue.startsWith('upload:')) setMode('upload')
      else setMode('draw')
    }
  }, [signatureValue])

  const activeValue = draftSignature
  const typedText = activeValue.startsWith('typed:')
    ? activeValue.slice('typed:'.length)
    : ''
  const uploadedDataUrl = activeValue.startsWith('upload:')
    ? activeValue.slice('upload:'.length)
    : ''
  const drawnDataUrl =
    activeValue && !activeValue.startsWith('typed:') && !activeValue.startsWith('upload:')
      ? activeValue
      : ''

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    }
  }

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    if (!hasDrawn) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drawingRef.current = true
    setHasDrawn(true)
    setConfirmed(false)
    const { x, y } = point(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineWidth = 2.8
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#1236a3'
  }

  const moveDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const { x, y } = point(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const endDrawing = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    if (canvasRef.current) {
      setDraftSignature(canvasRef.current.toDataURL('image/png'))
    }
  }

  const clearSignature = () => {
    const canvas = canvasRef.current
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    setHasDrawn(false)
    setDraftSignature('')
    setConfirmed(false)
    onChange('')
  }

  const confirmSignature = () => {
    let nextValue = draftSignature
    if (mode === 'draw' && canvasRef.current && hasDrawn) {
      nextValue = canvasRef.current.toDataURL('image/png')
      canvasRef.current.getContext('2d')?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
      setHasDrawn(false)
      setDraftSignature(nextValue)
    }
    if (!nextValue.trim()) return
    onChange(nextValue)
    setConfirmed(true)
  }

  const switchMode = (next: SignatureMode) => {
    setMode(next)
    setUploadError('')
    setConfirmed(false)
    if (next === 'type' && !typedText && signatoryName.trim()) {
      setDraftSignature(`typed:${signatoryName.trim()}`)
    }
  }

  const handleUpload = (file?: File) => {
    setUploadError('')
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setUploadError(t('signAgreement.uploadWrongType', 'Choose a PNG, JPG or WebP image.'))
      return
    }
    if (file.size > SIGNATURE_MAX_BYTES) {
      setUploadError(t('validation.fileTooLarge', { size: 2 }))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setDraftSignature(`upload:${String(reader.result)}`)
      setConfirmed(false)
    }
    reader.readAsDataURL(file)
  }

  const tabs: { key: SignatureMode; label: string }[] = [
    { key: 'draw', label: t('signAgreement.draw', 'Draw') },
    { key: 'type', label: t('signAgreement.type', 'Type') },
    { key: 'upload', label: t('signAgreement.upload', 'Upload') },
  ]

  return (
    <div className="space-y-3 rounded-[12px] border border-[#e2e8f6] bg-[#f8faff] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={fieldLabelClassName}>
          {t('accreditation.entityData.fields.legal.signatureLabel', 'Authorized Signature')}
          {required && <RequiredMark />}
        </span>

        <div
          role="tablist"
          className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[#dbe4f7] bg-white p-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={mode === tab.key}
              onClick={() => switchMode(tab.key)}
              className={cn(
                'h-full rounded-[6px] px-3.5 text-[13px] font-medium transition-colors',
                mode === tab.key
                  ? 'bg-[#1236a3] text-white shadow-xs'
                  : 'text-neutral-600 hover:bg-[#f3f6fd] hover:text-[#1236a3]'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Draw mode */}
      <div className={cn('space-y-2', mode !== 'draw' && 'hidden')}>
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={900}
            height={216}
            onPointerDown={startDrawing}
            onPointerMove={moveDrawing}
            onPointerUp={endDrawing}
            onPointerCancel={endDrawing}
            className="h-36 w-full cursor-crosshair touch-none rounded-[10px] border border-dashed border-[#7594f0] bg-white"
            aria-label={t('signAgreement.drawHint', 'Sign here with your finger, pen or mouse')}
          />
          {!hasDrawn && !drawnDataUrl && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-neutral-400">
              {t('signAgreement.drawHint', 'Sign here with your finger, pen or mouse')}
            </span>
          )}
          {!hasDrawn && drawnDataUrl && (
            <img
              src={drawnDataUrl}
              alt={t('accreditation.entityData.fields.legal.signatureLabel', 'Authorized Signature')}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
          )}
        </div>
      </div>

      {/* Type mode */}
      {mode === 'type' && (
        <div className="space-y-3">
          <TextField
            type="text"
            value={typedText}
            onChange={(e) => {
              setDraftSignature(e.target.value ? `typed:${e.target.value}` : '')
              setConfirmed(false)
            }}
            placeholder={
              signatoryName.trim() ||
              t('accreditation.entityData.fields.legal.signatoryPlaceholder', 'Type the full name')
            }
          />
          <div className="flex min-h-[88px] items-center justify-center rounded-[10px] border border-dashed border-[#7594f0] bg-white px-4 py-3">
            {typedText.trim() ? (
              <span
                dir="auto"
                className="text-[30px] text-[#1236a3]"
                style={{ fontFamily: TYPED_SIGNATURE_FONT }}
              >
                {typedText}
              </span>
            ) : (
              <span className="text-[13px] text-neutral-400">
                {t('accreditation.entityData.fields.legal.signaturePreviewHint', 'Your signature preview will appear here')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Upload mode */}
      {mode === 'upload' && (
        <div className="flex flex-col items-center gap-3 rounded-[10px] border border-dashed border-[#7594f0] bg-white p-4 text-center">
          {uploadedDataUrl ? (
            <img
              src={uploadedDataUrl}
              alt={t('accreditation.entityData.fields.legal.signatureLabel', 'Authorized Signature')}
              className="h-20 max-w-[220px] object-contain"
            />
          ) : (
            <AppIcon icon={UploadOutlineIcon} size={28} className="text-primary" />
          )}
          <p className="text-[12px] text-neutral-500">
            {t('accreditation.entityData.fields.legal.uploadSignatureHint', 'PNG, JPG or WebP signature / stamp image (up to 2 MB)')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="rounded-[var(--radius-sm)] border border-neutral-200 bg-white px-4 py-1.5 text-body-3-medium text-primary hover:bg-neutral-50"
            >
              {uploadedDataUrl ? t('common.changeFile') : t('register.selectFile')}
            </button>
          </div>
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            className="sr-only"
            onChange={(e) => {
              handleUpload(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {uploadError && <p className="text-small-light text-error-500">{uploadError}</p>}
        </div>
      )}

      {/* Action footer: Confirm signature + Clear signature */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!draftSignature.trim() && !hasDrawn}
            onClick={confirmSignature}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-[8px] px-4 text-[13px] font-semibold transition-colors',
              confirmed && signatureValue
                ? 'border border-[#26a65b] bg-[#f4fcf7] text-[#1f8b4c]'
                : 'bg-[#1236a3] text-white hover:bg-[#0e2c86] disabled:cursor-not-allowed disabled:opacity-45'
            )}
          >
            {confirmed && signatureValue && (
              <AppIcon icon={SuccessCircleIcon} size={16} className="shrink-0 text-[#26a65b]" />
            )}
            {confirmed && signatureValue
              ? t('accreditation.entityData.fields.legal.signatureConfirmed', 'Signature confirmed')
              : t('accreditation.entityData.fields.legal.confirmSignature', 'Confirm signature')}
          </button>
        </div>

        {(hasDrawn || Boolean(draftSignature) || Boolean(signatureValue)) && (
          <button
            type="button"
            onClick={clearSignature}
            className="rounded-[6px] px-3 py-1.5 text-[13px] font-medium text-error-500 hover:bg-[#fef2f2]"
          >
            {t('accreditation.entityData.fields.legal.clearSignature', 'Clear signature')}
          </button>
        )}
      </div>
    </div>
  )
}

export function LegalDeclarationsStep() {
  const { t, i18n } = useTranslation()
  const { form, update } = useApplicationForm()

  const standardNames = [
    ...form.selectedStandards.map((standard) => t(`accreditation.entityData.field.standards.${standard}`)),
    ...(form.otherStandardSelected ? [form.otherStandard] : []),
  ]
    .join(i18n.dir() === 'rtl' ? '، ' : ', ')

  const cbName =
    form.targetCabName.trim() ||
    t('accreditation.entityData.fields.legal.defaultCbPlaceholder', 'Certification Body')

  // An email is never a company name
  const entityName = form.organizationName.includes('@') ? '' : form.organizationName

  // The bold placeholder phrases render the real application data once known
  const replacements: Record<string, string> = {
    'اسم الجهة': entityName,
    '[Name of the Entity]': entityName,
    'اسم المواصفة': standardNames,
    '[Name of the Standard]': standardNames,
    'جهة المنح': cbName,
    '[CB Name]': cbName,
  }

  return (
    <div className="flex-1 space-y-5">
      {/* Section 1 */}
      <DashboardTourStep stepId="legal-declarations-letter">
        <SectionHeading title={t('accreditation.entityData.fields.legal.sectionOneTitle')} accordion>
        <FormSection>
          <div className="space-y-5 rounded-[var(--radius-sm)] bg-white p-5 text-neutral-900">
            <p className={cn(fieldBodyTextClassName, 'field-text')}>{boldPlaceholders(t('accreditation.entityData.fields.legal.greeting'), replacements)}</p>
            <p className={cn(fieldBodyTextClassName, 'field-text whitespace-pre-wrap')}>
              {boldPlaceholders(t('accreditation.entityData.fields.legal.applicationBody'), replacements)}
            </p>
            <p className={cn(fieldBodyTextClassName, 'field-text')}>{t('accreditation.entityData.fields.legal.closing')}</p>

            <div className="grid gap-5 pt-2 lg:grid-cols-2">
              <FormField
                label={t('accreditation.entityData.fields.legal.authorizedSignatory')}
                required={isFieldRequired('legalDeclarations', 'signatoryName', form)}
                variant="question"
              >
                <TextField
                  type="text"
                  value={form.signatoryName}
                  placeholder={t('accreditation.entityData.fields.legal.signatoryPlaceholder')}
                  onChange={(e) => update('signatoryName', e.target.value)}
                />
              </FormField>

              <FormField label={t('accreditation.entityData.fields.legal.date')} required={isFieldRequired('legalDeclarations', 'declarationDate', form)} variant="question">
                <DatePicker
                  value={form.declarationDate}
                  onChange={(date) => update('declarationDate', date)}
                  placeholder=""
                />
              </FormField>
            </div>

            <DeclarationSignaturePad
              signatureValue={form.signatorySignature}
              signatoryName={form.signatoryName}
              required={isFieldRequired('legalDeclarations', 'signatorySignature', form)}
              onChange={(sig) => update('signatorySignature', sig)}
            />
          </div>
        </FormSection>
      </SectionHeading>
      </DashboardTourStep>

      {/* Section 2 */}
      <DashboardTourStep stepId="legal-declarations-confidentiality">
        <SectionHeading title={t('accreditation.entityData.fields.legal.sectionTwoTitle')} accordion>
        <FormSection>
          <div className="rounded-[var(--radius-sm)] bg-white p-5 text-[#3d3d3d]">
            <p className={cn(fieldBodyTextClassName, 'field-text mb-4')}>{boldPlaceholders(t('accreditation.entityData.fields.legal.confidentialityIntro'), replacements)}</p>
            <ul className="space-y-2 ps-2">
              {[
                t('accreditation.entityData.fields.legal.confidentialityItem1'),
                t('accreditation.entityData.fields.legal.confidentialityItem2'),
                t('accreditation.entityData.fields.legal.confidentialityItem3'),
              ].map((item, i) => (
                <li key={i} className={cn(fieldBodyTextClassName, 'field-text flex gap-2')}>
                  <span className="mt-1 shrink-0">•</span>
                  <span>{boldPlaceholders(item, replacements)}</span>
                </li>
              ))}
            </ul>
          </div>
        </FormSection>
      </SectionHeading>
      </DashboardTourStep>

      {/* Certificate Data */}
      <DashboardTourStep stepId="legal-declarations-certificate-data">
        <SectionHeading title={t('accreditation.entityData.fields.legal.certificateDataTitle')} accordion>
        <FormSection>
          <div className="grid gap-5 lg:grid-cols-2">
            <FormField
              label={t('accreditation.entityData.fields.legal.certificateNameAr')}
              required={isFieldRequired('legalDeclarations', 'certificateNameAr', form)}
              variant="question"
            >
              <TextField
                type="text"
                value={form.certificateNameAr}
                onChange={(e) => update('certificateNameAr', e.target.value)}
              />
            </FormField>

            <FormField
              label={t('accreditation.entityData.fields.legal.certificateNameEn')}
              required={isFieldRequired('legalDeclarations', 'certificateNameEn', form)}
              variant="question"
            >
              <TextField
                type="text"
                value={form.certificateNameEn}
                onChange={(e) => update('certificateNameEn', e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <FormField
              label={t('accreditation.entityData.fields.legal.certificateAddressAr')}
              required={isFieldRequired('legalDeclarations', 'certificateAddressAr', form)}
              variant="question"
            >
              <TextField
                type="text"
                value={form.certificateAddressAr}
                onChange={(e) => update('certificateAddressAr', e.target.value)}
              />
            </FormField>

            <FormField
              label={t('accreditation.entityData.fields.legal.certificateAddressEn')}
              required={isFieldRequired('legalDeclarations', 'certificateAddressEn', form)}
              variant="question"
            >
              <TextField
                type="text"
                value={form.certificateAddressEn}
                onChange={(e) => update('certificateAddressEn', e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <FormField
              label={t('accreditation.entityData.fields.legal.certificateFieldAr')}
              required={isFieldRequired('legalDeclarations', 'certificateScopeAr', form)}
              variant="question"
            >
              <TextField
                type="text"
                value={form.certificateScopeAr}
                onChange={(e) => update('certificateScopeAr', e.target.value)}
              />
            </FormField>

            <FormField
              label={t('accreditation.entityData.fields.legal.certificateFieldEn')}
              required={isFieldRequired('legalDeclarations', 'certificateScopeEn', form)}
              variant="question"
            >
              <TextField
                type="text"
                value={form.certificateScopeEn}
                onChange={(e) => update('certificateScopeEn', e.target.value)}
              />
            </FormField>
          </div>
        </FormSection>
      </SectionHeading>
      </DashboardTourStep>

      {/* Acknowledgement */}
      <div className="space-y-4 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-6">
        <div data-no-validation-focus className="rounded-[var(--radius-sm)] bg-[#FCEAE84D] px-4 py-3">
          <p className="field-text text-[18px] leading-[1.6] text-error-500">
            {t('accreditation.entityData.fields.legal.submissionWarning')}
          </p>
        </div>

        <label className="flex cursor-pointer items-start gap-2">
          <Checkbox
            checked={form.agreed}
            onChange={() => update('agreed', !form.agreed)}
            className="mt-1"
          />
          <span className={fieldLabelClassName}>
            {t('accreditation.entityData.fields.legal.acknowledgement')}
            <RequiredMark />
          </span>
        </label>
      </div>
    </div>
  )
}
