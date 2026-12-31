import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WesternDigits } from '@/components/WesternDigits'
import { Checkbox, SelectField, TextField } from '@/components/ui'
import type {
  ApplicationBranch,
  ApplicationCertificate,
} from '@/lib/api/certificationApplicationApi'
import { ApiError } from '@/lib/api/client'
import type { FsmsDurationPayload } from '@/lib/api/fsmsDurationApi'
import {
  computeEnmsComplexityLocal,
  formatHalfDayTrace,
  previewWorkbookCalculation,
  suggestMd11ReductionPct,
  type EnmsInputsPayload,
  type StandardAdjustmentPayload,
  type WorkbookAuditType,
  type WorkbookCalculationResult,
  type WorkbookQuotationInputs,
} from '@/lib/api/workbookEngineApi'

interface QuotationWorkbookPanelProps {
  standards: string[]
  branches?: ApplicationBranch[]
  certificates?: ApplicationCertificate[]
  complexities: Record<string, string>
  /** The food safety answers; null while they are not complete. */
  fsmsInputs?: FsmsDurationPayload | null
  onChange: (state: {
    enmsInputs?: EnmsInputsPayload
    workbookInputs: WorkbookQuotationInputs
    valid: boolean
  }) => void
}

function readAnswer(certificates: ApplicationCertificate[], keys: string[]): string {
  for (const cert of certificates) {
    for (const key of keys) {
      const match = (cert.answers ?? []).find((a) => a.questionKey === key)
      if (match && match.answer !== undefined && match.answer !== null && String(match.answer).trim() !== '') {
        return String(match.answer).trim()
      }
    }
  }
  return ''
}

export function QuotationWorkbookPanel({
  standards: givenStandards,
  branches = [],
  certificates = [],
  complexities: givenComplexities,
  fsmsInputs = null,
  onChange,
}: QuotationWorkbookPanelProps) {
  const { t, i18n } = useTranslation()
  // the page above makes new ones each time it is drawn; here they change only when what is in them does
  const standardsKey = givenStandards.join(',')
  const standards = useMemo(() => standardsKey.split(',').filter(Boolean), [standardsKey])
  const complexitiesJson = JSON.stringify(givenComplexities)
  const complexities = useMemo<Record<string, string>>(() => JSON.parse(complexitiesJson), [complexitiesJson])
  const isRtl = i18n.language.startsWith('ar')
  const numAlignStyle = isRtl ? ({ textAlign: 'right' } as const) : undefined
  const hasEnms = standards.includes('ISO_50001')
  const hasMd9 = standards.includes('ISO_13485')
  const has9001And13485 = standards.includes('ISO_9001') && standards.includes('ISO_13485')
  const hasOhs = standards.includes('ISO_45001')
  const hasFood = standards.includes('ISO_22000') || standards.includes('FSSC_22000_V6')

  const [tj, setTj] = useState(() => readAnswer(certificates, ['iso50001.energyConsumptionTj', 'iso50001.annualEnergyConsumptionTj']))
  const [sources, setSources] = useState(() => readAnswer(certificates, ['iso50001.energySourcesCount']))
  const [seus, setSeus] = useState(() => readAnswer(certificates, ['iso50001.seuCount']))

  // The number of people the client gives for one standard; without an answer the server uses the employees in scope
  const inScope = Math.max(1, branches.reduce((acc, b) => acc + (Number(b.employeesInScope ?? b.employees ?? 0) || 0), 0))
  const ownPersonnel = (key: string) => Math.ceil(Number(readAnswer(certificates, [key]))) || 0
  const enmsPersonnel = ownPersonnel('iso50001.enmsEffectivePersonnel')
  const ismsPersonnel = ownPersonnel('iso27001.personsUnderControlCount')
  const md9Personnel = ownPersonnel('iso13485.effectiveQmsEmployeesCount')

  const [md9DistributionOnly, setMd9DistributionOnly] = useState(false)

  const [auditType, setAuditType] = useState<'' | WorkbookAuditType>('')
  const [inheritedEvent, setInheritedEvent] = useState<'' | 'SURVEILLANCE' | 'RECERTIFICATION'>('')
  const [adjustments, setAdjustments] = useState<Record<string, { pct: string; reason: string }>>({})
  const [integrationPct, setIntegrationPct] = useState('')
  const [abilityPct, setAbilityPct] = useState('')
  const [imsReductionPct, setImsReductionPct] = useState('')
  const [imsJustification, setImsJustification] = useState('')

  const initialSitesCount = Math.max(1, branches.length || 1)
  const [sitesCount, setSitesCount] = useState(String(initialSitesCount))
  const [samplingPermitted, setSamplingPermitted] = useState(false)
  const [siteReductionPct, setSiteReductionPct] = useState('')
  const [centralReductionPct, setCentralReductionPct] = useState('')
  const [remoteSharePct, setRemoteSharePct] = useState('')
  const [preview, setPreview] = useState<WorkbookCalculationResult | null>(null)
  const [previewError, setPreviewError] = useState('')

  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })
  const lastEmittedJsonRef = useRef('')
  const enmsCalc = useMemo(
    () => (hasEnms ? computeEnmsComplexityLocal(Number(tj), Number(sources), Number(seus)) : null),
    [hasEnms, tj, sources, seus],
  )

  const samplingLocked = hasMd9 && !md9DistributionOnly && Number(sitesCount) > 1
  const maxOnsiteFloor = useMemo(() => {
    if (standards.some((s) => ['ISO_9001', 'ISO_14001', 'ISO_45001', 'ISO_50001', 'ISO_13485', 'ISO_22301'].includes(s))) {
      return 80
    }
    if (standards.includes('ISO_27001')) return 70
    // Stage 1 of a food safety audit, about a third, is on site; the server checks the exact days
    return hasFood && !['SURVEILLANCE', 'RECERTIFICATION', 'TRANSFER_CLEAN'].includes(auditType) ? 34 : 0
  }, [standards, auditType, hasFood])
  const maxRemoteAllowed = 100 - maxOnsiteFloor
  const matrixSuggestion = useMemo(
    () => (standards.length >= 2 ? suggestMd11ReductionPct(Number(integrationPct), Number(abilityPct)) : 0),
    [standards.length, integrationPct, abilityPct],
  )

  useEffect(() => {
    const enmsValid = !hasEnms || (tj.trim() !== '' && sources.trim() !== '' && seus.trim() !== '' && enmsCalc !== null)
    const auditTypeValid = Boolean(auditType) && (auditType !== 'TRANSFER_CLEAN' || Boolean(inheritedEvent))
    const adjEntries: Record<string, StandardAdjustmentPayload> = {}
    let adjValid = true

    for (const code of standards) {
      const entry = adjustments[code]
      const pctNum = Number(entry?.pct || 0)
      const reason = entry?.reason?.trim() || ''
      if (!Number.isFinite(pctNum) || pctNum < -100 || pctNum > 200) adjValid = false
      if (pctNum !== 0 && reason.length < 3) adjValid = false
      adjEntries[code] = {
        ...(code === 'ISO_13485' ? { distributionOnlyScope: md9DistributionOnly } : {}),
        ...(pctNum !== 0 ? { adjustmentPct: pctNum, justification: reason } : {}),
      }
    }

    const imsNum = has9001And13485 ? 0 : Number(imsReductionPct || 0)
    const siteRedNum = Number(siteReductionPct || 0)
    const centralRedNum = Number(centralReductionPct || 0)
    const remoteNum = Number(remoteSharePct || 0)
    const sitesNum = Math.max(1, Math.floor(Number(sitesCount) || 1))

    const capsValid =
      sitesCount.trim() !== '' &&
      Number(sitesCount) >= 1 &&
      imsNum >= 0 &&
      imsNum <= 20 &&
      (imsNum === 0 || imsJustification.trim().length >= 3) &&
      siteRedNum >= 0 &&
      siteRedNum <= 50 &&
      centralRedNum >= 0 &&
      centralRedNum <= 20 &&
      remoteNum >= 0 &&
      remoteNum <= maxRemoteAllowed

    const workbookInputs: WorkbookQuotationInputs = {
      ...(auditType ? { auditType } : {}),
      ...(auditType === 'TRANSFER_CLEAN' && inheritedEvent ? { inheritedCycleEvent: inheritedEvent } : {}),
      sitesCount: sitesNum,
      samplingPermitted: samplingLocked ? false : samplingPermitted,
      siteReductionPct: siteRedNum,
      centralReductionPct: centralRedNum,
      integrationLevelPct: Number(integrationPct || 0),
      combinedAuditAbilityPct: Number(abilityPct || 0),
      imsReductionPct: imsNum,
      ...(imsNum > 0 && imsJustification.trim() ? { imsJustification: imsJustification.trim() } : {}),
      remoteSharePct: remoteNum,
      ...(hasMd9
        ? {
            iso13485DistributionOnly: md9DistributionOnly,
            iso13485DesignOrManufacture: !md9DistributionOnly,
          }
        : {}),
      standardAdjustments: adjEntries,
    }

    const enmsPayload: EnmsInputsPayload | undefined =
      hasEnms && enmsValid
        ? {
            energyConsumptionTJ: Number(tj),
            energySources: Number(sources),
            significantEnergyUses: Number(seus),
          }
        : undefined

    const nextState = {
      enmsInputs: enmsPayload,
      workbookInputs,
      valid: enmsValid && auditTypeValid && adjValid && capsValid,
    }
    const serialized = JSON.stringify(nextState)
    if (serialized !== lastEmittedJsonRef.current) {
      lastEmittedJsonRef.current = serialized
      onChangeRef.current(nextState)
    }
  }, [
    hasEnms,
    tj,
    sources,
    seus,
    enmsCalc,
    standards,
    adjustments,
    md9DistributionOnly,
    has9001And13485,
    imsReductionPct,
    imsJustification,
    siteReductionPct,
    centralReductionPct,
    remoteSharePct,
    sitesCount,
    maxRemoteAllowed,
    auditType,
    inheritedEvent,
    samplingLocked,
    samplingPermitted,
    integrationPct,
    abilityPct,
    hasMd9,
  ])

  useEffect(() => {
    const canPreview =
      Boolean(auditType) &&
      (auditType !== 'TRANSFER_CLEAN' || Boolean(inheritedEvent)) &&
      standards.length > 0 &&
      !standards.includes('ISO_17065') &&
      (!hasFood || Boolean(fsmsInputs)) &&
      (!standards.includes('ISO_14001') || (complexities.ISO_14001 && complexities.ISO_14001 !== 'SPECIAL')) &&
      (!standards.includes('ISO_45001') || Boolean(complexities.ISO_45001)) &&
      (!hasEnms || (tj.trim() !== '' && sources.trim() !== '' && seus.trim() !== '' && enmsCalc !== null))

    if (!canPreview) {
      setPreview(null)
      setPreviewError('')
      return
    }

    const timer = setTimeout(() => {
      previewWorkbookCalculation({
        effectivePersonnel: inScope,
        auditType,
        inheritedCycleEvent: inheritedEvent,
        sitesCount: Math.max(1, Math.floor(Number(sitesCount) || 1)),
        samplingPermitted: samplingLocked ? false : samplingPermitted,
        siteReductionPct: Number(siteReductionPct || 0),
        centralReductionPct: Number(centralReductionPct || 0),
        integrationLevelPct: Number(integrationPct || 0),
        combinedAuditAbilityPct: Number(abilityPct || 0),
        imsReductionPct: has9001And13485 ? 0 : Number(imsReductionPct || 0),
        remoteSharePct: Number(remoteSharePct || 0),
        previewMode: true,
        requireJustificationText: false,
        standards: standards.map((code) => ({
          standardCode: code,
          complexity: complexities[code],
          distributionOnlyScope: md9DistributionOnly,
          scopeCoversDesignOrManufacture: !md9DistributionOnly,
          adjustmentPct: Number(adjustments[code]?.pct || 0),
          ...(fsmsInputs && (code === 'ISO_22000' || code === 'FSSC_22000_V6') ? { fsmsInputs } : {}),
          ...(code === 'ISO_27001' && ismsPersonnel >= 1 ? { effectivePersonnel: ismsPersonnel } : {}),
          ...(code === 'ISO_13485' && md9Personnel >= 1 ? { effectivePersonnel: md9Personnel } : {}),
          ...(code === 'ISO_50001' && enmsCalc
            ? {
                energyConsumptionTJ: Number(tj),
                energySources: Number(sources),
                significantEnergyUses: Number(seus),
                ...(enmsPersonnel >= 1 ? { effectivePersonnel: enmsPersonnel } : {}),
              }
            : {}),
        })),
      })
        .then((result) => {
          setPreview(result)
          setPreviewError('')
        })
        .catch((failure) => {
          setPreview(null)
          setPreviewError(failure instanceof ApiError ? failure.message : '')
        })
    }, 250)

    return () => clearTimeout(timer)
  }, [
    inScope,
    enmsPersonnel,
    ismsPersonnel,
    md9Personnel,
    standards,
    complexities,
    hasEnms,
    tj,
    sources,
    seus,
    enmsCalc,
    auditType,
    inheritedEvent,
    sitesCount,
    samplingLocked,
    samplingPermitted,
    siteReductionPct,
    centralReductionPct,
    integrationPct,
    abilityPct,
    has9001And13485,
    imsReductionPct,
    remoteSharePct,
    md9DistributionOnly,
    adjustments,
    hasFood,
    fsmsInputs,
  ])

  return (
    <div className="space-y-4">
      {hasEnms && (
        <div className="space-y-4 rounded-[14px] border border-[#e5e7eb] bg-[#fafbfd] p-4 sm:p-5">
          <div>
            <h3 className="text-[15px] font-bold text-primary">{t('cab.quotationFlow.workbook.enmsTitle')}</h3>
            <p className="mt-0.5 text-[12px] text-neutral-500">{t('cab.quotationFlow.workbook.enmsSubtitle')}</p>
          </div>
          <div className="grid items-end gap-4 sm:grid-cols-3">
            <TextField
              id="enms-consumption-tj"
              label={t('cab.quotationFlow.workbook.consumptionTj')}
              type="number"
              min="0"
              step="0.01"
              required
              style={numAlignStyle}
              value={tj}
              onChange={(e) => setTj(e.target.value)}
            />
            <TextField
              id="enms-sources-count"
              label={t('cab.quotationFlow.workbook.energySources')}
              type="number"
              min="1"
              step="1"
              required
              style={numAlignStyle}
              value={sources}
              onChange={(e) => setSources(e.target.value)}
            />
            <TextField
              id="enms-seu-count"
              label={t('cab.quotationFlow.workbook.seuCount')}
              type="number"
              min="1"
              step="1"
              required
              style={numAlignStyle}
              value={seus}
              onChange={(e) => setSeus(e.target.value)}
            />
          </div>
          <p className="text-[13px] text-neutral-700">
            {t(`cab.quotationFlow.workbook.${enmsPersonnel >= 1 ? 'enmsPersonnel' : 'enmsPersonnelMissing'}`)}:{' '}
            <WesternDigits><strong>{enmsPersonnel >= 1 ? enmsPersonnel : inScope}</strong></WesternDigits>
          </p>
          {enmsCalc && (
            <p className="rounded-[8px] border border-[#dbe6ff] bg-[#f4f7ff] px-3 py-2 text-[13px] font-medium text-primary">
              {t('cab.quotationFlow.workbook.derivedComplexity')}:{' '}
              <WesternDigits>
                <strong>C = {enmsCalc.C.toFixed(2)}</strong> ({t(`cab.quotationFlow.complexity.${enmsCalc.level}`)})
              </WesternDigits>
            </p>
          )}
        </div>
      )}

      {([['ISO_27001', 'ISO/IEC 27001', ismsPersonnel], ['ISO_13485', 'ISO 13485', md9Personnel]] as const).map(
        ([code, name, people]) =>
          standards.includes(code) && (
            <p key={code} className="text-[13px] text-neutral-700">
              {t(`cab.quotationFlow.workbook.${people >= 1 ? 'ownPersonnel' : 'ownPersonnelMissing'}`, { standard: name })}:{' '}
              <WesternDigits><strong>{people >= 1 ? people : inScope}</strong></WesternDigits>
            </p>
          ),
      )}

      {hasMd9 && (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-[#ececec] bg-white px-4 py-3 text-[13px] font-medium text-neutral-800">
          <Checkbox
            checked={md9DistributionOnly}
            onChange={() => setMd9DistributionOnly((prev) => !prev)}
          />
          <span>{t('cab.quotationFlow.workbook.md9DistributionOnly')}</span>
        </label>
      )}

      <div className="space-y-5 rounded-[14px] border border-[#e5e7eb] bg-[#fafbfd] p-4 sm:p-5">
        <h3 className="text-[15px] font-bold text-primary">
          {t('cab.quotationFlow.workbook.modifiersToggle')}
        </h3>
        <div className="space-y-5">
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <SelectField
              id="workbook-audit-type"
              label={t('cab.quotationFlow.workbook.auditType')}
              required
              value={auditType}
              placeholder={t('cab.quotationFlow.workbook.auditTypePlaceholder')}
              options={(['INITIAL', 'RECERTIFICATION', 'TRANSFER_CLEAN', 'TRANSFER_AS_NEW'] as const).map((v) => ({
                value: v,
                label: t(`cab.quotationFlow.workbook.auditTypes.${v}`),
              }))}
              onChange={(v) => setAuditType(v as WorkbookAuditType)}
            />
            {auditType === 'TRANSFER_CLEAN' && (
              <SelectField
                id="workbook-inherited-event"
                label={t('cab.quotationFlow.workbook.inheritedEvent')}
                required
                value={inheritedEvent}
                placeholder={t('cab.quotationFlow.workbook.inheritedEventPlaceholder')}
                options={[
                  { value: 'SURVEILLANCE', label: t('cab.quotationFlow.requestType.SURVEILLANCE') },
                  { value: 'RECERTIFICATION', label: t('cab.quotationFlow.requestType.RECERTIFICATION') },
                ]}
                onChange={(v) => setInheritedEvent(v as 'SURVEILLANCE' | 'RECERTIFICATION')}
              />
            )}
            <TextField
              id="workbook-remote-pct"
              label={`${t('cab.quotationFlow.workbook.remoteSharePct')} \u200E(0–${maxRemoteAllowed}%)\u200E`}
              type="number"
              min="0"
              max={String(maxRemoteAllowed)}
              step="1"
              placeholder="0"
              style={numAlignStyle}
              error={
                Number(remoteSharePct || 0) < 0 || Number(remoteSharePct || 0) > maxRemoteAllowed
                  ? t('cab.quotationFlow.workbook.remoteShareRange', { max: maxRemoteAllowed })
                  : undefined
              }
              value={remoteSharePct}
              onChange={(e) => setRemoteSharePct(e.target.value)}
            />
          </div>

          {hasOhs && Number(remoteSharePct) > 0 && (
            <p className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
              {t('cab.quotationFlow.workbook.ohsRemoteNotice')}
            </p>
          )}

          {standards.map((code) => {
            const entry = adjustments[code] ?? { pct: '', reason: '' }
            const pctNum = Number(entry.pct || 0)
            return (
              <div key={code} className="space-y-3 rounded-[10px] border border-[#ececec] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span dir="ltr" className="inline-flex items-center rounded-[6px] bg-[#eef2fd] px-2.5 py-1 text-[12px] font-bold text-primary">
                    {code.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="grid items-start gap-4 sm:grid-cols-[240px_minmax(0,1fr)]">
                  <TextField
                    id={`adj-pct-${code}`}
                    label={t('cab.quotationFlow.workbook.adjustmentPct')}
                    type="number"
                    min="-100"
                    max="200"
                    step="1"
                    placeholder="0"
                    style={numAlignStyle}
                    error={pctNum < -100 || pctNum > 200 ? t('cab.quotationFlow.workbook.adjustmentRange') : undefined}
                    value={entry.pct}
                    onChange={(e) =>
                      setAdjustments((prev) => ({
                        ...prev,
                        [code]: { ...entry, pct: e.target.value },
                      }))
                    }
                  />
                  <TextField
                    id={`adj-reason-${code}`}
                    label={t('cab.quotationFlow.workbook.adjustmentJustification')}
                    required={pctNum !== 0}
                    placeholder={t('cab.quotationFlow.workbook.justificationPlaceholder')}
                    error={
                      pctNum !== 0 && entry.reason.trim().length < 3
                        ? t('cab.quotationFlow.workbook.justificationRequired')
                        : undefined
                    }
                    value={entry.reason}
                    onChange={(e) =>
                      setAdjustments((prev) => ({
                        ...prev,
                        [code]: { ...entry, reason: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            )
          })}

          {standards.length >= 2 && (
            <div className="space-y-3.5 rounded-[10px] border border-[#ececec] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[13px] font-bold text-primary">{t('cab.quotationFlow.workbook.imsSection')}</h4>
                {!has9001And13485 && (
                  <span className="rounded-full bg-[#eef2fd] px-2.5 py-0.5 text-[12px] font-semibold text-primary">
                    {t('cab.quotationFlow.workbook.matrixSuggestion')}: <WesternDigits>{matrixSuggestion}%</WesternDigits>
                  </span>
                )}
              </div>
              {has9001And13485 ? (
                <p className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
                  {t('cab.quotationFlow.workbook.md9PlusQmsAlert')}
                </p>
              ) : (
                <div className="grid items-end gap-4 sm:grid-cols-3">
                  <TextField
                    id="ims-integration-level"
                    label={t('cab.quotationFlow.workbook.integrationLevelPct')}
                    type="number"
                    min="0"
                    max="100"
                    step="5"
                    placeholder="0"
                    style={numAlignStyle}
                    value={integrationPct}
                    onChange={(e) => setIntegrationPct(e.target.value)}
                  />
                  <TextField
                    id="ims-ability-pct"
                    label={t('cab.quotationFlow.workbook.combinedAbilityPct')}
                    type="number"
                    min="0"
                    max="100"
                    step="5"
                    placeholder="0"
                    style={numAlignStyle}
                    value={abilityPct}
                    onChange={(e) => setAbilityPct(e.target.value)}
                  />
                  <TextField
                    id="ims-reduction-pct"
                    label={t('cab.quotationFlow.workbook.imsReductionPct')}
                    type="number"
                    min="0"
                    max="20"
                    step="1"
                    placeholder="0"
                    style={numAlignStyle}
                    value={imsReductionPct}
                    onChange={(e) => setImsReductionPct(e.target.value)}
                  />
                  {Number(imsReductionPct) > 0 && (
                    <div className="sm:col-span-3">
                      <TextField
                        id="ims-justification"
                        label={t('cab.quotationFlow.workbook.imsJustification')}
                        required
                        value={imsJustification}
                        onChange={(e) => setImsJustification(e.target.value)}
                      />
                    </div>
                  )}
                  {hasFood && (
                    <p className="text-[12px] text-neutral-500 sm:col-span-3">{t('cab.quotationFlow.workbook.imsFoodHint')}</p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 rounded-[10px] border border-[#ececec] bg-white p-4">
            <h4 className="text-[13px] font-bold text-primary">{t('cab.quotationFlow.workbook.multiSiteSection')}</h4>
            <div className="grid items-end gap-4 sm:grid-cols-3">
              <TextField
                id="md1-sites-count"
                label={t('cab.quotationFlow.workbook.sitesCount')}
                type="number"
                min="1"
                step="1"
                required
                style={numAlignStyle}
                value={sitesCount}
                onChange={(e) => setSitesCount(e.target.value)}
              />
              {Number(sitesCount) > 1 && (
                <>
                  <TextField
                    id="md1-site-reduction"
                    label={t('cab.quotationFlow.workbook.siteReductionPct')}
                    type="number"
                    min="0"
                    max="50"
                    step="1"
                    placeholder="0"
                    style={numAlignStyle}
                    value={siteReductionPct}
                    onChange={(e) => setSiteReductionPct(e.target.value)}
                  />
                  <TextField
                    id="md1-central-reduction"
                    label={t('cab.quotationFlow.workbook.centralReductionPct')}
                    type="number"
                    min="0"
                    max="20"
                    step="1"
                    placeholder="0"
                    style={numAlignStyle}
                    value={centralReductionPct}
                    onChange={(e) => setCentralReductionPct(e.target.value)}
                  />
                </>
              )}
            </div>
            {Number(sitesCount) > 1 && (
              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-neutral-800">
                  <Checkbox
                    checked={samplingLocked ? false : samplingPermitted}
                    disabled={samplingLocked}
                    onChange={() => setSamplingPermitted((prev) => !prev)}
                  />
                  <span>{t('cab.quotationFlow.workbook.samplingPermitted')}</span>
                </label>
                {samplingLocked && (
                  <p className="text-[12px] text-[#92400e]">{t('cab.quotationFlow.workbook.samplingLockedAlert')}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {previewError && (
        <p role="alert" className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#b91c1c]">
          {previewError}
        </p>
      )}

      {preview && (() => {
        const split = formatHalfDayTrace(preview.output.S22_totalAuditDays, preview.output.S23_minOnsiteDays)
        return (
          <div className="rounded-[12px] border border-[#dbe6ff] bg-[#f4f7ff] px-4 py-3 text-[13px]">
            <p className="font-bold text-primary">{t('cab.quotationFlow.workbook.liveSummaryTitle')}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-4">
              <div>
                <span className="text-neutral-500">{t('cab.quotationFlow.workbook.totalDays')}: </span>
                <WesternDigits><strong>{split.total}</strong></WesternDigits>
              </div>
              <div>
                <span className="text-neutral-500">{t('cab.quotationFlow.workbook.minOnsiteDays')}: </span>
                <WesternDigits><strong>{split.minOnsite}</strong></WesternDigits>
              </div>
              <div>
                <span className="text-neutral-500">{t('cab.quotationFlow.workbook.maxRemoteDays')}: </span>
                <WesternDigits><strong>{split.maxRemote}</strong></WesternDigits>
              </div>
              {preview.multiSite.sitesCount > 1 && (
                <div>
                  <span className="text-neutral-500">{t('cab.quotationFlow.workbook.sampledSites')}: </span>
                  <WesternDigits><strong>{preview.multiSite.S17_sitesToSample}</strong></WesternDigits>
                </div>
              )}
            </div>
            {preview.output.S25_warnings.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 ps-5 text-[12px] text-[#92400e]">
                {preview.output.S25_warnings.map((w, idx) => (
                  <li key={`${w.code}-${idx}`}>[{w.code}] {w.message}</li>
                ))}
              </ul>
            )}
          </div>
        )
      })()}
    </div>
  )
}
