import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { ApplicationPicker } from '@/components/dashboard/cab/ApplicationPicker'
import { markTourPending } from '@/context/TourContext'
import { WorkflowProgressCard as SharedWorkflowProgressCard } from '@/components/dashboard/cab/WorkflowProgressCard'
import {
  AppIcon,
  ArrowRightIcon,
  BuildingsIcon,
  ChevronDownIcon,
  DownloadIcon,
  FileTextIcon,
  HistoryIcon,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { APPLICATION_STATUS_LABEL_KEYS } from '@/lib/applicationStatus'
import {
  computeFeasibilityMetrics,
  getCabApplicationTechnicalFeasibility,
  saveFeasibility,
  type AssessmentStatus,
  type CabApplicationTechnicalFeasibility,
  type FeasibilityChange,
} from '@/lib/api/cabApplicationTechnicalFeasibilityApi'
import { listQuotationApplications } from '@/lib/api/cabApplicationQuotationApi'
import { useCabApplicationWorkflow } from '@/lib/api/cabWorkflowReality'
import { ROUTES, cabApplicationQuotationPath, cabApplicationTechnicalFeasibilityPath } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { useFitScale } from '@/lib/useFitScale'
import { downloadFieldsDocument } from '@/lib/tableTools'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { useApplicationTechnicalFeasibilityTourSteps } from '@/config/applicationTechnicalFeasibilityTourSteps'
import { useHasModule, useMay } from '@/lib/subscription/store'
import { useLive } from '@/lib/live'
import { toast } from '@/lib/toast'
import { getUserErrorMessage } from '@/lib/errorMessages'

type Translate = ReturnType<typeof useTranslation>['t']

const cardClassName = 'rounded-[16px] border border-[#ececec] bg-white'

type TabKey =
  | 'details'
  | 'documents'
  | 'reviewComments'
  | 'informationRequired'
  | 'technicalFeasibility'
  | 'history'

function StatusBadge({
  label,
  variant,
  pill = false,
  showCheck = true,
}: {
  label: string
  variant: 'inProgress' | 'feasible' | 'partial' | 'notFeasible' | 'neutral'
  pill?: boolean
  showCheck?: boolean
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold',
        pill ? 'rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-none' : 'rounded-[4px]',
        variant === 'inProgress' && 'bg-[#e8edfc] text-[#1236a3]',
        variant === 'feasible' && 'bg-[#eafaf1] text-[#16a34a]',
        variant === 'partial' && 'bg-[#fff7e6] text-[#d97706]',
        variant === 'notFeasible' && 'bg-[#fde8e8] text-[#e74c3c]',
        variant === 'neutral' && 'bg-[#f3f4f6] text-[#989898]'
      )}
    >
      {variant === 'feasible' && showCheck && <span aria-hidden>✓</span>}
      {label}
    </span>
  )
}

function assessmentVariant(status: AssessmentStatus): 'feasible' | 'partial' | 'notFeasible' | 'neutral' {
  if (status === 'feasible') return 'feasible'
  if (status === 'partiallyFeasible') return 'partial'
  if (status === 'notFeasible') return 'notFeasible'
  return 'neutral'
}

function SummaryField({ icon, label, value }: { icon?: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 shrink-0 items-start gap-2">
      {icon ? <span className="mt-0.5 shrink-0 text-[#1236a3]">{icon}</span> : null}
      <div className="min-w-0 whitespace-nowrap">
        <p className="text-[11px] font-semibold text-[#989898]">{label}</p>
        <div className="text-[13px] font-bold leading-snug text-[#000000]">{value}</div>
      </div>
    </div>
  )
}

function AvatarInitials({ initials, color = '#7c3aed', size = 'md' }: { initials: string; color?: string; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full font-bold text-white',
        size === 'lg' ? 'size-9 text-[11px]' : 'size-7 text-[10px]'
      )}
      style={{ backgroundColor: color }}
    >
      {initials}
    </span>
  )
}

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-400 rtl-flip">
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ClientIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.5 20c1.4-3.6 4.4-5.5 7.5-5.5s6.1 1.9 7.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function BoxIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M3.5 7.5L12 3l8.5 4.5V16.5L12 21l-8.5-4.5V7.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M3.5 7.5L12 12l8.5-4.5M12 12v9" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}

function GearIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M19.4 13.5a7.5 7.5 0 0 0 0-3l1.9-1.5-2-3.4-2.3.7a7.4 7.4 0 0 0-2.6-1.5L14 2h-4l-.4 2.3a7.4 7.4 0 0 0-2.6 1.5l-2.3-.7-2 3.4L4.6 10.5a7.5 7.5 0 0 0 0 3l-1.9 1.5 2 3.4 2.3-.7c.75.66 1.63 1.17 2.6 1.5L10 22h4l.4-2.3a7.4 7.4 0 0 0 2.6-1.5l2.3.7 2-3.4-1.9-1.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ChecklistDocIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6.5 3h8l4 4v13.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 12.5l1.8 1.8 3.7-3.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function InfoIcon({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8v5M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function FeasibilityDonut({ percent, feasible }: { percent: number; feasible: boolean }) {
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (percent / 100) * circumference
  const color = feasible ? '#16a34a' : '#d97706'

  return (
    <div className="relative flex size-28 items-center justify-center">
      <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
        <circle cx="56" cy="56" r={radius} fill="none" stroke="#ececec" strokeWidth="10" />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[22px] font-bold" style={{ color }}>{percent}%</span>
    </div>
  )
}

const ASSESSMENT_STATUS_OPTIONS: AssessmentStatus[] = [
  'pending',
  'feasible',
  'partiallyFeasible',
  'notFeasible',
  'notApplicable',
]

const STATUS_DOT_COLORS: Record<AssessmentStatus, string> = {
  feasible: 'bg-[#16a34a]',
  partiallyFeasible: 'bg-[#f59e0b]',
  notFeasible: 'bg-[#e74c3c]',
  notApplicable: 'bg-[#989898]',
  pending: 'bg-[#94a3b8]',
}

const STATUS_PILL_STYLES: Record<'feasible' | 'partial' | 'notFeasible' | 'neutral', string> = {
  feasible: 'bg-[#eafaf1] text-[#16a34a] border-[#bbf7d0]',
  partial: 'bg-[#fff7e6] text-[#d97706] border-[#fde68a]',
  notFeasible: 'bg-[#fde8e8] text-[#e74c3c] border-[#fecaca]',
  neutral: 'bg-[#f3f4f6] text-[#64748b] border-[#e2e8f0]',
}

function StatusPickerPill({
  value,
  options,
  disabled,
  ariaLabel,
  onChange,
}: {
  value: AssessmentStatus
  options: Array<{ value: AssessmentStatus; label: string }>
  disabled?: boolean
  ariaLabel: string
  onChange: (next: AssessmentStatus) => void
}) {
  const variant = assessmentVariant(value)
  const currentLabel = options.find((opt) => opt.value === value)?.label ?? value

  if (disabled) {
    return <StatusBadge label={currentLabel} variant={variant} />
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className={cn(
            'inline-flex max-w-full items-center justify-center gap-1 rounded-[6px] border px-2.5 py-1 text-[11px] font-bold leading-tight transition-shadow hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#1236a3]/25',
            STATUS_PILL_STYLES[variant],
          )}
        >
          {variant === 'feasible' && <span aria-hidden>✓</span>}
          <span className="truncate">{currentLabel}</span>
          <AppIcon icon={ChevronDownIcon} size={12} className="shrink-0 opacity-75" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="center"
          sideOffset={6}
          className="z-50 min-w-[185px] rounded-[10px] border border-[#e2e2e2] bg-white p-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.12)]"
        >
          {options.map((option) => {
            const active = option.value === value
            return (
              <DropdownMenu.Item
                key={option.value}
                onSelect={() => onChange(option.value)}
                className={cn(
                  'flex cursor-pointer select-none items-center justify-between gap-2.5 rounded-[6px] px-2.5 py-2 text-[12px] font-medium outline-none transition-colors data-[highlighted]:bg-[#f4f7ff]',
                  active ? 'bg-[#eef2fc] font-semibold text-[#1236a3]' : 'text-neutral-800',
                )}
              >
                <span className="flex items-center gap-2">
                  <span className={cn('size-2 shrink-0 rounded-full', STATUS_DOT_COLORS[option.value])} />
                  <span>{option.label}</span>
                </span>
                {active && <span className="text-[12px] font-bold text-[#1236a3]" aria-hidden>✓</span>}
              </DropdownMenu.Item>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function AssessmentTable({
  data,
  t,
  disabled,
  onChangeRow,
}: {
  data: CabApplicationTechnicalFeasibility
  t: Translate
  disabled?: boolean
  onChangeRow: (areaKey: string, patch: { status?: AssessmentStatus; comments?: string }) => void
}) {
  const legend = [
    { key: 'feasible', color: 'bg-[#16a34a]' },
    { key: 'partiallyFeasible', color: 'bg-[#f59e0b]' },
    { key: 'notFeasible', color: 'bg-[#e74c3c]' },
    { key: 'notApplicable', color: 'bg-[#989898]' },
    { key: 'pending', color: 'bg-[#94a3b8]' },
  ] as const

  const statusOptions = ASSESSMENT_STATUS_OPTIONS.map((value) => ({
    value,
    label: t(`cab.applications.technicalFeasibility.assessment.status.${value}`),
  }))

  return (
    <section className={cn(cardClassName, 'min-w-0 overflow-hidden')}>
      <div className="border-b border-[#ececec] px-4 py-3 sm:px-5">
        <h2 className="text-[15px] font-bold text-[#1236a3]">
          {t('cab.applications.technicalFeasibility.assessment.title')}
        </h2>
      </div>
      <div className="hidden md:block">
        <table className="w-full table-fixed border-collapse text-start [&_td:not(:last-child)]:border-r [&_td:not(:last-child)]:border-[#ececec] [&_th:not(:last-child)]:border-r [&_th:not(:last-child)]:border-white/20">
          <colgroup>
            <col className="w-[22%]" />
            <col className="w-[24%]" />
            <col className="w-[18%]" />
            <col className="w-[36%]" />
          </colgroup>
          <thead>
            <tr className="bg-[#1236a3] text-[13px] font-semibold text-white">
              <th className="px-3 py-3.5 text-center">{t('cab.applications.technicalFeasibility.assessment.columns.area')}</th>
              <th className="px-3 py-3.5 text-center">{t('cab.applications.technicalFeasibility.assessment.columns.assessment')}</th>
              <th className="px-3 py-3.5 text-center">{t('cab.applications.technicalFeasibility.assessment.columns.status')}</th>
              <th className="px-3 py-3.5 text-center">{t('cab.applications.technicalFeasibility.assessment.columns.comments')}</th>
            </tr>
          </thead>
          <tbody>
            {data.assessments.map((row) => (
              <tr key={row.id} className="border-b border-[#ececec] text-[12px] text-[#000000] last:border-b-0">
                <td className="px-3 py-3 font-semibold align-middle">{t(`cab.applications.technicalFeasibility.assessment.areas.${row.areaKey}`)}</td>
                <td className="px-3 py-3 font-medium align-middle break-words">
                  {row.assessment === 'Not assessed yet'
                    ? row.status === 'pending'
                      ? t('cab.applications.technicalFeasibility.assessment.status.pending')
                      : t(`cab.applications.technicalFeasibility.assessment.status.${row.status}`)
                    : row.assessment}
                </td>
                <td className="px-2.5 py-3 text-center align-middle">
                  <StatusPickerPill
                    value={row.status}
                    options={statusOptions}
                    disabled={disabled}
                    ariaLabel={t(`cab.applications.technicalFeasibility.assessment.areas.${row.areaKey}`)}
                    onChange={(next) => onChangeRow(row.areaKey, { status: next })}
                  />
                </td>
                <td className="px-3 py-2.5 font-medium align-middle break-words text-[#000000]">
                  {disabled ? (
                    row.comments || '—'
                  ) : (
                    <textarea
                      rows={row.comments.length > 48 ? 2 : 1}
                      value={row.comments}
                      onChange={(event) => onChangeRow(row.areaKey, { comments: event.target.value })}
                      placeholder={t('cab.applications.technicalFeasibility.comments.placeholder')}
                      className="w-full resize-none rounded-[6px] border border-transparent bg-transparent px-2 py-1.5 text-[12px] leading-snug text-[#000000] transition-colors placeholder:text-neutral-400 hover:border-[#e2e8f0] hover:bg-[#fafbfd] focus:border-[#1236a3] focus:bg-white focus:outline-none"
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-3 px-4 py-4 md:hidden">
        {data.assessments.map((row) => (
          <div key={row.id} className="rounded-[12px] border border-[#ececec] p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[13px] font-semibold text-[#000000]">
                {t(`cab.applications.technicalFeasibility.assessment.areas.${row.areaKey}`)}
              </p>
              <StatusPickerPill
                value={row.status}
                options={statusOptions}
                disabled={disabled}
                ariaLabel={t(`cab.applications.technicalFeasibility.assessment.areas.${row.areaKey}`)}
                onChange={(next) => onChangeRow(row.areaKey, { status: next })}
              />
            </div>
            <p className="text-[13px] font-medium text-[#000000]">{row.assessment}</p>
            {disabled ? (
              row.comments ? <p className="text-[12px] text-neutral-500">{row.comments}</p> : null
            ) : (
              <textarea
                rows={2}
                value={row.comments}
                onChange={(event) => onChangeRow(row.areaKey, { comments: event.target.value })}
                placeholder={t('cab.applications.technicalFeasibility.comments.placeholder')}
                className="w-full resize-none rounded-[8px] border border-[#e2e8f0] bg-[#fafbfd] px-2.5 py-1.5 text-[12px] text-[#000000] placeholder:text-neutral-400 focus:border-[#1236a3] focus:bg-white focus:outline-none"
              />
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-[#ececec] px-4 py-3 text-[11px] font-semibold sm:px-5">
        <span className="text-[#000000]">{t('cab.applications.technicalFeasibility.assessment.legend.title')}</span>
        {legend.map((item) => (
          <span key={item.key} className="flex items-center gap-1.5 text-[#000000]">
            <span className={cn('size-2.5 rounded-full', item.color)} />
            {t(`cab.applications.technicalFeasibility.assessment.status.${item.key}`)}
          </span>
        ))}
      </div>
    </section>
  )
}

function CommentsSection({ data, t }: { data: CabApplicationTechnicalFeasibility; t: Translate }) {
  return (
    <section className={cn(cardClassName, 'min-w-0 p-4 sm:p-5')}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-[#1236a3]">
          {t('cab.applications.technicalFeasibility.comments.title')}
        </h2>
        <button type="button" className="text-[12px] font-semibold text-[#1236a3] hover:underline">
          + {t('cab.applications.technicalFeasibility.actions.addInternalComment')}
        </button>
      </div>
      <div className="space-y-4">
        {data.internalComments.map((comment) => (
          <div key={`${comment.author}-${comment.time}`}>
            <div className="flex flex-wrap items-center gap-2">
              <AvatarInitials initials={comment.initials} color={comment.color} />
              <span className="text-[13px] font-bold text-[#000000]">{comment.author}</span>
              <span className="rounded-full bg-[#e8edfc] px-2 py-0.5 text-[10px] font-semibold text-[#1236a3]">
                {comment.role}
              </span>
              <span className="text-[11px] font-medium text-[#989898]">
                {comment.date} {comment.time}
              </span>
            </div>
            <div className="mt-2 rounded-[8px] border border-[#ececec] bg-[#fafafa] px-4 py-3">
              <p className="text-[12px] leading-relaxed text-[#000000]">{comment.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function AuditTeamCard({
  data,
  t,
  disabled,
  onToggleMember,
}: {
  data: CabApplicationTechnicalFeasibility
  t: Translate
  disabled?: boolean
  onToggleMember: (memberId: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const selectedIds = new Set(data.auditTeam.map((member) => member.id))
  const showPicker = !disabled && (editing || (data.auditTeam.length === 0 && data.availablePersonnel.length > 0))

  return (
    <section className={cn(cardClassName, 'min-w-0 p-5')}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold text-[#1236a3]">
          {t('cab.applications.technicalFeasibility.auditTeam.title')}
        </h3>
        {!disabled && (
          <button
            type="button"
            onClick={() => setEditing((prev) => !prev)}
            className="shrink-0 rounded-[6px] border border-[#d6e0fa] bg-[#f4f7ff] px-2.5 py-1 text-[12px] font-semibold text-[#1236a3] transition-colors hover:bg-[#e8edfc]"
          >
            {editing ? t('common.done', { defaultValue: 'Done' }) : t('cab.applications.technicalFeasibility.auditTeam.edit')}
          </button>
        )}
      </div>
      {data.auditTeam.length === 0 && (
        <p className="mb-3 rounded-[10px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2.5 text-[12px] font-medium text-[#92400e]">
          {t('cab.applications.technicalFeasibility.auditTeam.emptyWarning', {
            defaultValue: 'No proposed audit team assigned yet. Assign at least one qualified auditor to confirm feasibility.',
          })}
        </p>
      )}
      {showPicker && (
        <div className="mb-4 space-y-2 rounded-[10px] border border-[#ececec] bg-[#fafafa] p-3">
          {data.availablePersonnel.length === 0 ? (
            <p className="text-[12px] text-neutral-500">
              {t('cab.applications.technicalFeasibility.auditTeam.noPersonnel', {
                defaultValue: 'No auditors found in the competence register.',
              })}
            </p>
          ) : (
            data.availablePersonnel.map((person) => {
              const checked = selectedIds.has(person.id)
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => onToggleMember(person.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-start text-[12px] transition-colors',
                    checked ? 'border-[#1236a3] bg-[#eef2fc] font-semibold text-[#1236a3]' : 'border-[#e2e2e2] bg-white text-neutral-800 hover:border-[#b6c6f5]',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded-[4px] border text-[10px] font-bold',
                        checked ? 'border-[#1236a3] bg-[#1236a3] text-white' : 'border-neutral-300 bg-white text-transparent',
                      )}
                      aria-hidden
                    >
                      ✓
                    </span>
                    <span>{person.name}</span>
                  </span>
                  <span className="text-[11px]">{t(`cab.applications.technicalFeasibility.auditTeam.roles.${person.roleKey}`)}</span>
                </button>
              )
            })
          )}
        </div>
      )}
      {data.auditTeam.length > 0 && (
        <ul className="space-y-4">
          {data.auditTeam.map((member) => (
            <li key={member.id} className="flex items-start gap-3">
              <AvatarInitials initials={member.initials} color={member.color} size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-bold text-[#000000]">{member.name}</p>
                  <span className="rounded-full bg-[#e8edfc] px-2.5 py-0.5 text-[10px] font-semibold text-[#1236a3]">
                    {t(`cab.applications.technicalFeasibility.auditTeam.roles.${member.roleKey}`)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-medium text-[#989898]">{member.certification}</p>
                <p className="text-[11px] font-medium text-[#989898]">
                  {t('cab.applications.technicalFeasibility.auditTeam.experience', { value: member.experience })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ResourcesCard({ data, t }: { data: CabApplicationTechnicalFeasibility; t: Translate }) {
  return (
    <section className={cn(cardClassName, 'min-w-0 p-5')}>
      <h3 className="mb-4 text-[14px] font-bold text-[#1236a3]">
        {t('cab.applications.technicalFeasibility.resources.title')}
      </h3>
      <ul className="space-y-3">
        {data.resources.map((resource) => (
          <li key={resource.key} className="flex items-center justify-between gap-3 text-[12px] font-medium text-[#000000]">
            <span>{t(`cab.applications.technicalFeasibility.resources.items.${resource.key}`)}</span>
            <StatusBadge
              label={t(
                resource.available
                  ? 'cab.applications.technicalFeasibility.resources.available'
                  : 'cab.applications.technicalFeasibility.resources.unavailable',
              )}
              variant={resource.available ? 'feasible' : 'neutral'}
              pill
              showCheck={false}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function RecommendationCard({
  data,
  t,
  disabled,
  onProceed,
}: {
  data: CabApplicationTechnicalFeasibility
  t: Translate
  disabled?: boolean
  onProceed: () => void
}) {
  const ready = data.isFeasible && !disabled
  const blockers: string[] = []
  if (data.unassessedCount > 0) {
    blockers.push(
      t('cab.applications.technicalFeasibility.recommendation.unassessedBlocker', {
        count: data.unassessedCount,
        defaultValue: '{{count}} feasibility area(s) have not been assessed yet.',
      }),
    )
  }
  if (data.notFeasibleCount > 0) {
    blockers.push(
      t('cab.applications.technicalFeasibility.recommendation.notFeasibleBlocker', {
        count: data.notFeasibleCount,
        defaultValue: '{{count}} area(s) are marked Not Feasible.',
      }),
    )
  }
  if (data.auditTeam.length === 0) {
    blockers.push(
      t('cab.applications.technicalFeasibility.recommendation.noTeamBlocker', {
        defaultValue: 'No proposed audit team has been assigned.',
      }),
    )
  }

  return (
    <section
      className={cn(
        'rounded-[16px] border p-5',
        ready ? 'border-[#b6d0ff] bg-[#e8edfc]' : 'border-[#fde68a] bg-[#fffbeb]',
      )}
    >
      <div className="flex items-start gap-2.5">
        <InfoIcon className={cn('mt-0.5', ready ? 'text-[#1236a3]' : 'text-[#b45309]')} />
        <div className="min-w-0">
          <h3 className={cn('text-[14px] font-bold', ready ? 'text-[#1236a3]' : 'text-[#92400e]')}>
            {ready
              ? t('cab.applications.technicalFeasibility.recommendation.title')
              : t('cab.applications.technicalFeasibility.recommendation.incompleteTitle', {
                  defaultValue: 'Feasibility Assessment Incomplete',
                })}
          </h3>
          {ready ? (
            <p className="mt-1.5 text-[12px] font-medium leading-snug text-[#000000]">
              {t('cab.applications.technicalFeasibility.recommendation.text')}
            </p>
          ) : (
            <ul className="mt-1.5 list-disc space-y-1 ps-4 text-[12px] font-medium leading-snug text-[#92400e]">
              {blockers.map((blocker) => (
                <li key={blocker}>{blocker}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <Button
        variant="outline"
        className="mt-5 w-full h-11 px-4 text-[14px] font-medium"
        icon={<AppIcon icon={ArrowRightIcon} size={18} />}
        iconPosition="end"
        disabled={!ready}
        onClick={onProceed}
      >
        {t('cab.applications.technicalFeasibility.actions.proceedToQuotation')}
      </Button>
    </section>
  )
}

function ReviewSummaryCard({ data, t }: { data: CabApplicationTechnicalFeasibility; t: Translate }) {
  return (
    <section className={cn(cardClassName, 'flex min-w-0 flex-col items-center p-4 sm:flex-row sm:items-center sm:gap-6')}>
      <div>
        <h3 className="mb-3 text-[14px] font-bold text-[#1236a3]">
          {t('cab.applications.technicalFeasibility.reviewSummary.title')}
        </h3>
        <p className={cn('text-[12px] font-semibold', data.isFeasible ? 'text-[#16a34a]' : 'text-[#b45309]')}>
          {t('cab.applications.technicalFeasibility.reviewSummary.feasibleCount', {
            count: data.feasibleCount,
            total: data.totalAssessments,
          })}
        </p>
      </div>
      <FeasibilityDonut percent={data.feasibilityPercent} feasible={data.isFeasible} />
    </section>
  )
}

function KeyInformationCard({ data, t }: { data: CabApplicationTechnicalFeasibility; t: Translate }) {
  return (
    <section className={cn(cardClassName, 'min-w-0 p-5')}>
      <h3 className="mb-4 text-[14px] font-bold text-[#1236a3]">
        {t('cab.applications.technicalFeasibility.keyInformation.title')}
      </h3>
      <dl className="space-y-4 text-[12px]">
        <div>
          <dt className="font-semibold text-[#989898]">{t('cab.applications.technicalFeasibility.keyInformation.requestedOn')}</dt>
          <dd className="mt-0.5 font-bold text-[#000000]">
            {data.requestedOnDate} {data.requestedOnTime}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#989898]">{t('cab.applications.technicalFeasibility.keyInformation.requestedBy')}</dt>
          <dd className="mt-0.5 font-bold text-[#000000]">{data.requestedBy.name}</dd>
        </div>
        <div>
          <dt className="font-semibold text-[#989898]">{t('cab.applications.technicalFeasibility.keyInformation.dueDate')}</dt>
          <dd className="mt-0.5 font-bold text-[#000000]">{data.assessmentDueDate}</dd>
        </div>
      </dl>
    </section>
  )
}

function WorkflowProgressSidebar({ data, t }: { data: CabApplicationTechnicalFeasibility; t: Translate }) {
  const steps = useCabApplicationWorkflow(t, {
    applicationId: data.rawApplicationId,
    orderNumber: data.applicationId,
    status: data.applicationStatus || 'TECHNICAL_FEASIBILITY',
  })

  return (
    <SharedWorkflowProgressCard
      steps={steps}
      title={t('cab.applications.receipt.sections.workflowProgress')}
      viewFullLabel={t('cab.applications.receipt.actions.viewFullWorkflow')}
      statusLabels={{
        completed: t('cab.applications.receipt.workflow.completed'),
        inProgress: t('cab.applications.receipt.workflow.inProgress'),
        pending: t('cab.applications.receipt.workflow.pending'),
      }}
    />
  )
}

function TabPlaceholder({ message }: { message: string }) {
  return (
    <section className={cn(cardClassName, 'flex min-h-[200px] items-center justify-center p-6')}>
      <p className="text-center text-[13px] font-medium text-[#989898]">{message}</p>
    </section>
  )
}

function stripNumberedTitle(title: string) {
  return title.replace(/^\d+\.\s*/, '')
}

const TABS: TabKey[] = [
  'details',
  'documents',
  'reviewComments',
  'informationRequired',
  'technicalFeasibility',
  'history',
]

const TAB_LABEL_KEYS: Record<TabKey, string> = {
  details: 'cab.applications.review.tabs.applicationDetails',
  documents: 'cab.applications.review.tabs.documents',
  reviewComments: 'cab.applications.review.tabs.reviewComments',
  informationRequired: 'cab.sidebar.informationRequired',
  technicalFeasibility: 'cab.sidebar.technicalFeasibility',
  history: 'cab.applications.review.tabs.history',
}

function TechnicalFeasibilityView({ applicationId }: { applicationId: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const scale = useFitScale()
  const [searchParams] = useSearchParams()
  const clientId = searchParams.get('clientId') ?? undefined
  const [data, setData] = useState<CabApplicationTechnicalFeasibility | null>(null)
  const [loading, setLoading] = useState(true)
  const has = useHasModule()
  const mayAssess = useMay()('APPLICATIONS')
  const [activeTab, setActiveTab] = useState<TabKey>('technicalFeasibility')

  useEffect(() => {
    let cancelled = false
    getCabApplicationTechnicalFeasibility(applicationId, clientId).then((result) => {
      if (!cancelled) {
        setData(result)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [applicationId, clientId])

  // Saved shortly after the last change, so typing a comment is one request and not one per letter.
  const pending = useRef<FeasibilityChange>({})
  const saveTimer = useRef<number | undefined>(undefined)
  const rawId = data?.rawApplicationId
  const flush = useCallback(async () => {
    window.clearTimeout(saveTimer.current)
    const change = pending.current
    if (!rawId || !Object.keys(change).length) return true
    pending.current = {}
    try {
      await saveFeasibility(rawId, change)
      return true
    } catch (error) {
      pending.current = { ...change, ...pending.current, rows: { ...change.rows, ...pending.current.rows } }
      toast.error(getUserErrorMessage(error, t))
      return false
    }
  }, [rawId, t])
  useEffect(() => () => void flush(), [flush]) // leaving the page saves the last words too
  const change = (next: CabApplicationTechnicalFeasibility, changed: FeasibilityChange) => {
    setData({ ...next, ...computeFeasibilityMetrics(next.assessments, next.auditTeam) })
    pending.current = { ...pending.current, ...changed, rows: { ...pending.current.rows, ...changed.rows } }
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => void flush(), 600)
  }

  useLive(async () => {
    if (!(await flush())) return
    const now = await getCabApplicationTechnicalFeasibility(applicationId, clientId)
    if (!Object.keys(pending.current).length) setData(now) // else it is read again after that save
  })

  const tourSteps = useApplicationTechnicalFeasibilityTourSteps()

  if (loading || !data) {
    return (
      <CabLayout className="bg-white">
        <div className="flex flex-1 items-center justify-center p-6 text-[14px] text-neutral-500">
          {t('common.loading')}
        </div>
      </CabLayout>
    )
  }

  // Finding 1 & #11: feasibility does not hand a rejected or unassessed/teamless application to quotation.
  const isRejected = data.applicationStatus === 'REJECTED'
  const readOnly = isRejected || !mayAssess
  const canProceed = !isRejected && data.isFeasible
  const realStatusKey =
    APPLICATION_STATUS_LABEL_KEYS[data.applicationStatus as keyof typeof APPLICATION_STATUS_LABEL_KEYS] ?? 'underReview'

  const updateRow = (areaKey: string, patch: { status?: AssessmentStatus; comments?: string }) => {
    const row = data.assessments.find((item) => item.areaKey === areaKey)
    if (!row) return
    const next = { ...row, ...patch }
    change(
      { ...data, assessments: data.assessments.map((item) => (item === row ? next : item)) },
      { rows: { [areaKey]: { status: next.status, comments: next.comments } } },
    )
  }

  const toggleTeamMember = (memberId: string) => {
    const auditTeam = data.auditTeam.some((member) => member.id === memberId)
      ? data.auditTeam.filter((member) => member.id !== memberId)
      : data.availablePersonnel.filter((person) => person.id === memberId || data.auditTeam.some((m) => m.id === person.id))
    const resources = data.resources.map((res) => (res.key === 'technicalExpertsOnCall' ? { ...res, available: auditTeam.length > 0 } : res))
    change({ ...data, auditTeam, resources }, { teamIds: auditTeam.map((member) => member.id) })
  }

  const proceedToQuotation = async () => {
    if (canProceed && (await flush())) navigate(cabApplicationQuotationPath(applicationId, clientId))
  }

  return (
    <CabLayout
      className="bg-white"
      tourId="cab-application-technical-feasibility"
      tourSteps={tourSteps}
      onTourComplete={() => {
        markTourPending('cab-application-quotation')
        navigate(cabApplicationQuotationPath(applicationId, clientId))
      }}
    >
        <DashboardTourStep steps={tourSteps} stepId="header">
          <div>
            <CabHeader title={stripNumberedTitle(t('cab.applications.technicalFeasibility.title'))} />
          </div>
        </DashboardTourStep>

        <div className="flex min-w-0 flex-1 overflow-hidden bg-white">
        <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto bg-white">
          <div className="flex min-w-0 flex-col gap-4 p-3 sm:gap-5 sm:p-5 lg:p-6">
            <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <div className="flex min-w-0 flex-col gap-4 sm:gap-5" style={{ zoom: scale }}>
                <DashboardTourStep steps={tourSteps} stepId="page-header">
                  <div className="flex flex-col gap-4">
                    <nav
                      className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]"
                      aria-label="breadcrumb"
                    >
                      <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
                        {t('cab.applications.technicalFeasibility.breadcrumb.home')}
                      </Link>
                      <Chevron />
                      <span className="font-light text-neutral-400">
                        {t('cab.applications.technicalFeasibility.breadcrumb.applications')}
                      </span>
                      <Chevron />
                      <span className="font-light text-neutral-400">{data.applicationId}</span>
                      <Chevron />
                      <span className="font-medium text-neutral-700">
                        {t('cab.applications.technicalFeasibility.breadcrumb.current')}
                      </span>
                    </nav>
                    <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:flex-wrap sm:items-center">
                      <div>
                        <h1 className="text-[28px] font-bold leading-tight text-neutral-900">
                          {stripNumberedTitle(t('cab.applications.technicalFeasibility.title'))}
                        </h1>
                        <p className="mt-1 text-[14px] text-neutral-500">
                          {t('cab.applications.technicalFeasibility.subtitle')}
                        </p>
                      </div>
                      <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-3 sm:ms-auto sm:w-auto">
                        <Button
                          variant="outline"
                          className="w-full sm:w-auto h-11 px-4 text-[14px] font-medium"
                          icon={<AppIcon icon={DownloadIcon} size={18} />}
                          onClick={() =>
                            downloadFieldsDocument(`${data.applicationId}-feasibility.html`, data.applicationId, [
                              { label: t('cab.applications.technicalFeasibility.keyInformation.client'), value: data.client },
                              { label: t('cab.applications.technicalFeasibility.keyInformation.primaryStandard'), value: data.primaryStandard },
                              ...data.assessments.map((row) => ({
                                label: t(`cab.applications.technicalFeasibility.assessment.areas.${row.areaKey}`),
                                value: `${t(`cab.applications.technicalFeasibility.assessment.status.${row.status}`)} — ${row.comments}`,
                              })),
                            ])
                          }
                        >
                          {t('cab.applications.technicalFeasibility.actions.downloadAssessment')}
                        </Button>
                        <Button
                          variant="primary"
                          className="w-full sm:w-auto h-11 px-4 text-[14px] font-medium"
                          icon={<AppIcon icon={ArrowRightIcon} size={18} />}
                          iconPosition="end"
                          disabled={!canProceed}
                          onClick={proceedToQuotation}
                        >
                          {t('cab.applications.technicalFeasibility.actions.proceedToQuotation')}
                        </Button>
                        {isRejected && (
                          <p className="w-full text-end text-[12px] leading-relaxed text-neutral-500">
                            {t('cab.applications.review.reviewActions.closedNotice')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </DashboardTourStep>

                <DashboardTourStep steps={tourSteps} stepId="summary-card">
                  <section className={cn(cardClassName, 'min-w-0 overflow-hidden p-4 sm:p-6')}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-[10px] bg-[#e8edfc] text-[#1236a3]">
                        <AppIcon icon={FileTextIcon} size={28} />
                      </span>
                      <span className="text-[24px] font-bold leading-none text-[#000000] sm:text-[26px]">{data.applicationId}</span>
                      <StatusBadge
                        label={t(`cab.applicationRegister.status.${realStatusKey}`)}
                        variant={isRejected ? 'notFeasible' : data.isFeasible ? 'feasible' : 'inProgress'}
                        pill
                      />
                    </div>

                    <div className="mt-6 flex flex-wrap items-start gap-x-5 gap-y-4 pb-1 xl:justify-between">
                      <SummaryField icon={<ClientIcon />} label={t('cab.applications.technicalFeasibility.summary.client')} value={data.client} />
                      <SummaryField icon={<BoxIcon />} label={t('cab.applications.technicalFeasibility.summary.applicationType')} value={data.applicationType} />
                      <SummaryField icon={<GearIcon />} label={t('cab.applications.technicalFeasibility.summary.certificationBody')} value={data.certificationBody} />
                      <SummaryField icon={<ChecklistDocIcon />} label={t('cab.applications.technicalFeasibility.summary.standardScheme')} value={data.primaryStandard} />
                      <SummaryField
                        icon={<AppIcon icon={BuildingsIcon} size={18} />}
                        label={t('cab.applications.technicalFeasibility.summary.sites')}
                        value={String(data.sitesCount)}
                      />
                      <SummaryField
                        label={t('cab.applications.technicalFeasibility.summary.requestedOn')}
                        value={
                          <>
                            <span className="block">{data.requestedOnDate}</span>
                            <span className="block text-[11px] font-medium text-[#989898]">{data.requestedOnTime}</span>
                          </>
                        }
                      />
                      <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                        <AvatarInitials initials={data.requestedBy.initials} color="#7c3aed" />
                        <div>
                          <p className="text-[11px] font-semibold text-[#989898]">
                            {t('cab.applications.technicalFeasibility.summary.requestedBy')}
                          </p>
                          <p className="text-[13px] font-bold leading-tight text-[#000000]">{data.requestedBy.name}</p>
                          <p className="text-[10px] font-medium text-[#989898]">{data.requestedBy.role}</p>
                        </div>
                      </div>
                    </div>
                  </section>
                </DashboardTourStep>

                <DashboardTourStep steps={tourSteps} stepId="tabs">
                  <div className="flex flex-wrap items-center gap-1 border-b border-[#ececec]">
                    {TABS.filter((tab) => tab !== 'informationRequired' || has('APPLICATIONS_INFORMATION')).map((tab) => {
                      const active = activeTab === tab
                      const badge = tab === 'documents' ? data.documentCount : undefined
                      return (
                        <button
                          key={tab}
                          type="button"
                          aria-selected={active}
                          onClick={() => setActiveTab(tab)}
                          className={cn(
                            'flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors',
                            active ? 'border-[#1236a3] text-[#1236a3]' : 'border-transparent text-[#000000] hover:text-[#000000]'
                          )}
                        >
                          {t(TAB_LABEL_KEYS[tab])}
                          {badge !== undefined && <span>({badge})</span>}
                          {tab === 'history' && <AppIcon icon={HistoryIcon} size={13} />}
                        </button>
                      )
                    })}
                  </div>
                </DashboardTourStep>

                {activeTab === 'technicalFeasibility' && (
                  <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="flex min-w-0 flex-col gap-4">
                      <DashboardTourStep steps={tourSteps} stepId="assessment-table">
                        <AssessmentTable data={data} t={t} disabled={readOnly} onChangeRow={updateRow} />
                      </DashboardTourStep>
                      <DashboardTourStep steps={tourSteps} stepId="comments-section">
                        <CommentsSection data={data} t={t} />
                      </DashboardTourStep>
                      <DashboardTourStep steps={tourSteps} stepId="review-summary">
                        <ReviewSummaryCard data={data} t={t} />
                      </DashboardTourStep>
                    </div>
                    <DashboardTourStep steps={tourSteps} stepId="audit-team">
                      <div className="flex min-w-0 flex-col gap-4">
                        <AuditTeamCard data={data} t={t} disabled={readOnly} onToggleMember={toggleTeamMember} />
                        <ResourcesCard data={data} t={t} />
                        <RecommendationCard data={data} t={t} disabled={isRejected} onProceed={proceedToQuotation} />
                        <KeyInformationCard data={data} t={t} />
                      </div>
                    </DashboardTourStep>
                  </div>
                )}

                {activeTab !== 'technicalFeasibility' && (
                  <TabPlaceholder message={t('cab.applications.technicalFeasibility.tabPlaceholder')} />
                )}
              </div>

              <DashboardTourStep steps={tourSteps} stepId="workflow-progress">
                <div className="flex min-w-0 flex-col gap-4">
                  <WorkflowProgressSidebar data={data} t={t} />
                </div>
              </DashboardTourStep>
            </div>
          </div>

          <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#ececec] px-5 py-4">
            <p className="text-[12px] text-[#000000]">{t('cab.applications.technicalFeasibility.footer.copyright')}</p>
            <div className="flex items-center gap-4 text-[12px]">
              <button type="button" className="font-semibold text-[#1236a3] hover:underline">
                {t('cab.applications.technicalFeasibility.footer.privacyPolicy')}
              </button>
              <span className="text-[#000000]">{t('cab.applications.technicalFeasibility.footer.termsOfUse')}</span>
            </div>
          </footer>
        </div>
      </div>
    </CabLayout>
  )
}

export function CabApplicationTechnicalFeasibilityPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { applicationId } = useParams()

  if (applicationId) {
    return <TechnicalFeasibilityView key={applicationId} applicationId={applicationId} />
  }

  return (
    <CabLayout className="bg-white">
      <CabHeader title={stripNumberedTitle(t('cab.applications.technicalFeasibility.title'))} notificationCount={2} />
      <div className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <ApplicationPicker
          title={t('cab.quotationEditor.selectApplication')}
          hint={t('cab.quotationEditor.selectHint')}
          actionLabel={t('cab.applications.technicalFeasibility.openSelected')}
          loadApplications={listQuotationApplications}
          statusLabel={t('cab.quotationEditor.reviewComplete')}
          onSelect={(application) =>
            navigate(cabApplicationTechnicalFeasibilityPath(application.id, application.clientId || undefined))
          }
        />
      </div>
    </CabLayout>
  )
}
