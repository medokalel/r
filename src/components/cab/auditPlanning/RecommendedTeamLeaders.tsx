import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { recommendationIssueText, type TeamRecommendation } from '@/lib/api/teamRecommendationsApi'

interface RecommendedTeamLeadersProps {
  items: TeamRecommendation[] | null
  /** The people were checked against the selected dates. */
  dated: boolean
  selectedId: string
  onUse: (employeeProfileId: string) => void
}

/** The best team leaders for the audit, scored on the standards and IAF codes each is approved for. */
export function RecommendedTeamLeaders({ items, dated, selectedId, onUse }: RecommendedTeamLeadersProps) {
  const { t } = useTranslation()
  if (!items?.length) return null

  return (
    <div className="space-y-2 rounded-[10px] border border-[#dfe6f7] bg-[#f4f7ff] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold text-neutral-900">{t('cab.auditPlanning.create.recommended.title', 'Recommended team leaders')}</h3>
        {dated && (
          <span className="text-[12px] text-neutral-500">{t('cab.auditPlanning.create.recommended.checked', 'Checked on the selected dates')}</span>
        )}
      </div>
      {items.slice(0, 3).map((item) => (
        <div key={item.employeeProfileId} className="flex items-center justify-between gap-3 rounded-[8px] border border-[#ececec] bg-white px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-neutral-900">{item.fullName}</p>
            <p className="text-[12px] text-neutral-500">
              {t('cab.auditPlanning.create.recommended.approved', 'Approved for {{standards}} of {{standardsTotal}} standards and {{codes}} of {{codesTotal}} IAF codes', {
                standards: item.standardsCovered,
                standardsTotal: item.standardsTotal,
                codes: item.iafCovered,
                codesTotal: item.iafTotal,
              })}
            </p>
            {item.issues.map((issue) => (
              <p key={issue.code} className="text-[12px] font-medium text-[#b45309]">{recommendationIssueText(t, issue)}</p>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#e6e9f2]" aria-hidden>
              <div className="h-full rounded-full bg-[#1236a3]" style={{ width: `${item.score}%` }} />
            </div>
            <span className="w-7 text-end text-[13px] font-bold text-[#1236a3]">{item.score}</span>
            <Button type="button" size="sm" disabled={!item.eligible || item.employeeProfileId === selectedId} onClick={() => onUse(item.employeeProfileId)}>
              {item.employeeProfileId === selectedId ? t('cab.auditPlanning.create.recommended.selected', 'Selected') : t('cab.auditPlanning.create.recommended.use', 'Use')}
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
