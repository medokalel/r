import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Quotation, QuotationEvent } from '@/lib/api/cabQuotationApi'

interface DaysContext {
  event: QuotationEvent
  /** The event's days are part of the combined initial-audit fee. */
  included: boolean
  code: string
  phaseTitle: string
}

/**
 * The audit programme of a quotation as one card per standard (initial certification, surveillance 1 and 2,
 * recertification). Shared by the CAB's quotation and the client's offer. `renderDays` lets the CAB edit the
 * days of an event; return null to show them as text.
 */
export function QuotationProgrammeCards({
  quotation,
  money,
  renderDays,
}: {
  quotation: Quotation
  money: (value: string | number) => string
  renderDays?: (context: DaysContext) => ReactNode | null
}) {
  const { t } = useTranslation()
  return (
    <>
    {quotation.standardCodesUsed.map((code) => {
      const events = quotation.events.filter((event) => event.standardCode === code)
      const breakdown = quotation.standardBreakdown?.find((row) => row.standardCode === code)
      const initial = events.filter((event) => ['STAGE_1', 'STAGE_2'].includes(event.auditEventType))
      const initialFee = breakdown?.initialAuditFee ?? (quotation.standardCodesUsed.length === 1 ? quotation.initialAuditFee : null)
      const initialDays = breakdown?.initialAuditDays ?? (quotation.standardCodesUsed.length === 1 ? quotation.initialAuditDays : null)
      const combinedInitial = Number(initialDays) > 0 && initial.length > 0 && initial.every((event) => Number(event.auditDays) === 0 && Number(event.auditFee) === 0)
      const phases = [
        { title: t('cab.quotationFlow.initialCertification'), hint: t('cab.quotationFlow.initialHint'), events: initial },
        { title: t('cab.quotationFlow.event.SURVEILLANCE_1'), hint: t('cab.quotationFlow.surveillance1Hint'), events: events.filter((event) => event.auditEventType === 'SURVEILLANCE_1') },
        { title: t('cab.quotationFlow.event.SURVEILLANCE_2'), hint: t('cab.quotationFlow.surveillance2Hint'), events: events.filter((event) => event.auditEventType === 'SURVEILLANCE_2') },
        { title: t('cab.quotationFlow.event.RECERTIFICATION'), hint: t('cab.quotationFlow.recertificationHint'), events: events.filter((event) => event.auditEventType === 'RECERTIFICATION') },
      ]
      const visiblePhases = phases.filter((phase) => phase.events.length > 0)
      const gridCols =
        visiblePhases.length <= 1
          ? 'xl:grid-cols-1'
          : visiblePhases.length === 2
            ? 'md:grid-cols-2 xl:grid-cols-2'
            : visiblePhases.length === 3
              ? 'md:grid-cols-3 xl:grid-cols-3'
              : 'md:grid-cols-2 xl:grid-cols-4'
      return (
        <div key={code} className="overflow-hidden rounded-[16px] border border-[#cbd5ff]">
          <div className="flex min-h-[48px] flex-wrap items-center justify-between gap-3 bg-[#1636aa] px-4 py-2 text-[14px] leading-5 text-white">
            <h3 className="rounded-[8px] border border-[#cbd5ff] bg-[#f5f7ff] px-2.5 py-1 text-[12px] font-medium leading-4 text-black">{code.replaceAll('_', ' ')}</h3>
            {breakdown && <span>{Number(breakdown.totalAuditDays)} {t('cab.quotationFlow.dayUnit', { count: Number(breakdown.totalAuditDays) })} · <strong>{money(breakdown.totalAuditFee)}</strong></span>}
          </div>
          <div className={`grid grid-cols-1 divide-y divide-[#ececec] ${gridCols} xl:divide-x xl:divide-y-0`}>
            {visiblePhases.map((phase, index) => (
              <div key={phase.title} className="flex min-w-0 flex-col px-4 py-4 text-[14px] leading-5">
                <>
                <div className="mb-3 flex items-start gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#e8edfc] font-bold text-primary">{index + 1}</span>
                  <div><h4 className="text-[14px] font-semibold leading-5">{phase.title}</h4><p className="text-[12px] font-normal leading-4 text-neutral-600">{phase.hint}</p></div>
                </div>
                <div className="mb-3 flex-1 space-y-2">
                  {index === 0 && combinedInitial ? (
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="min-w-0 text-neutral-600">{t('cab.quotationFlow.combinedStages')}</span>
                      <span className="flex shrink-0 items-center gap-2"><strong>{Number(initialDays)}</strong><span className="text-neutral-500">{t('cab.quotationFlow.dayUnit', { count: Number(initialDays) })}</span></span>
                    </div>
                  ) : phase.events.map((event) => {
                    const included = Number(quotation.initialAuditDays) > 0 && index === 0 && Number(event.auditFee) === 0
                    return (
                      <div key={event.id}>
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <span className="min-w-0 text-neutral-600">{index === 0 ? t(`cab.quotationFlow.event.${event.auditEventType}`) : t('cab.quotationEditor.auditDays')}</span>
                          <span className="flex shrink-0 items-center gap-2">
                            {renderDays?.({ event, included, code, phaseTitle: phase.title }) ?? <strong>{Number(event.auditDays)}</strong>}
                            <span className="text-neutral-500">{t('cab.quotationFlow.dayUnit', { count: Number(event.auditDays) })}</span>
                          </span>
                        </div>
                        {event.manualOverride && <p className="text-[12px] font-normal leading-4 text-neutral-600">{t('cab.quotationFlow.overridden')}</p>}
                      </div>
                    )
                  })}
                </div>
                <div className="border-t border-dashed border-[#ececec] pt-2">
                  <p className="text-[16px] font-bold leading-6">{phase.events.length ? money(index === 0 && initialFee != null ? initialFee : phase.events.reduce((sum, event) => sum + Number(event.auditFee), 0)) : '—'}</p>
                  {phase.events.length > 0 && <p className="text-[12px] font-normal leading-4 text-neutral-600">{money(phase.events[0].dailyRate)} / {t('cab.quotationFlow.singleDay')}</p>}
                </div>
                </>
              </div>
            ))}
          </div>
        </div>
      )
    })}
    </>
  )
}
