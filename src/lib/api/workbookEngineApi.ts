import { authorizedRequest } from '@/lib/api/authorizedClient'

export interface EnmsInputsPayload {
  energyConsumptionTJ: number
  energySources: number
  significantEnergyUses: number
}

export interface StandardAdjustmentPayload {
  qmsRiskCategory?: 'HIGH' | 'MEDIUM' | 'LOW'
  adjustmentPct?: number
  justification?: string
  distributionOnlyScope?: boolean
}

export type WorkbookAuditType =
  | 'INITIAL'
  | 'SURVEILLANCE'
  | 'RECERTIFICATION'
  | 'TRANSFER_CLEAN'
  | 'TRANSFER_AS_NEW'

export interface WorkbookQuotationInputs {
  auditType?: WorkbookAuditType
  inheritedCycleEvent?: 'SURVEILLANCE' | 'RECERTIFICATION'
  certificateSuspended?: boolean
  sitesCount?: number
  samplingPermitted?: boolean
  recertSamplingBasis?: 'SQRT' | 'SQRT_0_8'
  recertSamplingJustification?: string
  siteReductionPct?: number
  centralReductionPct?: number
  integrationLevelPct?: number
  combinedAuditAbilityPct?: number
  imsReductionPct?: number
  imsJustification?: string
  remoteSharePct?: number
  iso13485DistributionOnly?: boolean
  iso13485DesignOrManufacture?: boolean
  standardAdjustments?: Record<string, StandardAdjustmentPayload>
}

export interface WorkbookWarningItem {
  code: string
  standard?: string
  message: string
}

export interface WorkbookCalculationResult {
  effectiveAuditType: string
  perStandard: Array<{
    standardCode: string
    engine: string
    documentVersion: string
    complexity: string | null
    S1_baseDays: number
    S2_addonReducibleDays: number
    S3_addonFixedDays: number
    S4_initialSubtotalDays: number
    S5_maxReductionPct: number
    S6_appliedAdjustmentPct: number
    S7_adjustedInitialDays: number
    S8_cycleFactor: number
    S9_auditTypeDays: number
    S10_minimumFloorDays: number
    S11_perStandardDaysPerSite: number
    S12_minOnsiteSharePct: number
    foodTrace?: object | null
  }>
  ims: {
    S13_sumIndividualTimes: number
    S14_matrixSuggestionPct: number
    S15_imsReductionAppliedPct: number
    S16_integratedDays: number
    hasIso9001And13485Minimum25PctIncrease: boolean
  }
  multiSite: {
    sitesCount: number
    samplingPermitted: boolean
    S17_sitesToSample: number
    randomSampleMinSites: number
    S19_sampledSitesDays: number
    S20_centralFunctionDays: number
    S21_totalBeforeRounding: number
  }
  output: {
    S22_totalAuditDays: number
    onsiteFloorPct: number
    S23_minOnsiteDays: number
    S24_maxRemoteDays: number
    S25_warnings: WorkbookWarningItem[]
    S25_warningText: string
  }
  auditTrail: {
    engineVersion: string
    calculatedAt: string
    documentVersions: Record<string, string>
    guardsTriggered: string[]
  }
}

export interface AuditEngineTrace {
  mode: string
  initial?: WorkbookCalculationResult
  surveillance?: WorkbookCalculationResult
  recertificationReference?: WorkbookCalculationResult
  primaryCalculation?: WorkbookCalculationResult
}

/** Pure client-side ISO 50003:2021 Annex A complexity formula (E1–E5). */
export function computeEnmsComplexityLocal(
  tj: number,
  sources: number,
  seus: number,
): { C: number; level: 'LOW' | 'MEDIUM' | 'HIGH'; f1: number; f2: number; f3: number } | null {
  if (!Number.isFinite(tj) || tj < 0 || !Number.isInteger(sources) || sources < 1 || !Number.isInteger(seus) || seus < 1) {
    return null
  }
  const f1 = tj > 2000 ? 1.6 : tj > 200 ? 1.4 : tj > 20 ? 1.2 : 1.0
  const f2 = sources >= 4 ? 1.4 : sources === 3 ? 1.2 : 1.0
  const f3 = seus >= 16 ? 1.6 : seus >= 11 ? 1.4 : seus >= 7 ? 1.3 : seus >= 4 ? 1.2 : 1.0
  const C = Number((0.25 * f1 + 0.25 * f2 + 0.5 * f3).toFixed(2))
  const level = C > 1.35 ? 'HIGH' : C >= 1.15 ? 'MEDIUM' : 'LOW'
  return { C, level, f1, f2, f3 }
}

/** Pure client-side IAF MD 11 Figure 1 matrix suggestion (0..20%). */
const MD11_GRID = [
  [0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0],
  [0, 0, 5, 5, 5, 5],
  [0, 0, 5, 10, 10, 10],
  [0, 0, 5, 10, 15, 15],
  [0, 0, 5, 10, 15, 20],
]

export function suggestMd11ReductionPct(integrationPct: number, abilityPct: number): number {
  const clamp = (v: number) => Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0))
  const r = Math.min(5, Math.floor((clamp(integrationPct) + 1e-6) / 20))
  const c = Math.min(5, Math.floor((clamp(abilityPct) + 1e-6) / 20))
  return MD11_GRID[r][c]
}

export function previewWorkbookCalculation(payload: Record<string, unknown>): Promise<WorkbookCalculationResult> {
  return authorizedRequest('/audit-engine/calculate-preview', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * Formats S22 / S23 / S24 into clean 0.5-day (half-day) scheduling units for UI display:
 * - total: rounded to 0.5 (no trailing .00)
 * - minOnsite: rounded UP to 0.5 so the minimum 80%/70% on-site floor is never violated
 * - maxRemote: total - minOnsite (rounded DOWN to 0.5 so remote cap is never exceeded)
 */
export function formatHalfDayTrace(s22: number, s23: number): {
  total: number
  minOnsite: number
  maxRemote: number
} {
  const total = Math.round(Number(s22 || 0) * 2) / 2
  const minOnsite = Math.min(total, Math.ceil(Number(s23 || 0) * 2 - 1e-9) / 2)
  const maxRemote = Math.max(0, Math.round((total - minOnsite) * 2) / 2)
  return { total, minOnsite, maxRemote }
}
