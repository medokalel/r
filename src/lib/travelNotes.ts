import type { TFunction } from 'i18next'
import type { AuditTravelEstimate } from '@/lib/api/cabAuditPlanningApi'

const daysBetween = (first: string, last: string) => Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1

/**
 * The travel notes of an audit plan: the costs of the saved travel estimate (worked out from the CAB's travel
 * policy) first, then whatever the CAB wrote by hand. A block written by an earlier estimate is replaced.
 */
export function travelNotesFromEstimate(estimate: AuditTravelEstimate, existing: string, t: TFunction, language: string): string {
  const money = (amount: number) => new Intl.NumberFormat(language, { style: 'currency', currency: estimate.currency, maximumFractionDigits: 2 }).format(amount)
  const heading = t('cab.travelCosts.heading')
  const block = [
    heading,
    t('cab.travelCosts.daysSummary', { count: daysBetween(estimate.firstDay, estimate.lastDay) }),
    ...estimate.lines.map((line) => `${t(`cab.travelEstimate.lines.${line.key}`)}: ${money(line.amount)}`),
    `${t('cab.travelEstimate.total')}: ${money(estimate.total)}`,
  ].join('\n')
  const lines = existing.split('\n')
  const manual = lines[0] === heading ? lines.slice(lines.findIndex((line, index) => index > 0 && line === '') + 1 || lines.length).join('\n') : existing
  return manual.trim() ? `${block}\n\n${manual.trim()}` : block
}
