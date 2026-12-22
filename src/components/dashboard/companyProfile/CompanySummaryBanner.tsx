import { useTranslation } from 'react-i18next'
import { AppIcon, BuildingIcon, SuccessCircleIcon } from '@/components/icons'
import { getLocalizedSectorOptions } from './constants'
import { useProfileForm } from './ProfileFormContext'

function normalizeSectorKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
}

function humanizeSectorFallback(raw: string): string {
  if (/[\u0600-\u06ff]/.test(raw)) return raw
  const cleaned = raw.replace(/_/g, ' ').trim()
  if (!cleaned) return raw
  return cleaned
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
}

/** Turns a stored sector code (e.g. FOOD_AND_BEVERAGE) into its translated label. */
export function useSectorLabel(): (raw: string) => string {
  const { t } = useTranslation()
  const sectorLabelMap = new Map<string, string>()
  for (const opt of getLocalizedSectorOptions(t)) {
    sectorLabelMap.set(opt.value, opt.label)
    sectorLabelMap.set(normalizeSectorKey(opt.value), opt.label)
    sectorLabelMap.set(normalizeSectorKey(opt.label), opt.label)
  }
  return (raw) =>
    sectorLabelMap.get(raw) ?? sectorLabelMap.get(normalizeSectorKey(raw)) ?? humanizeSectorFallback(raw)
}

export function CompanySummaryBanner({ incompleteKey = 'incompleteBranches' }: { incompleteKey?: string }) {
  const { t } = useTranslation()
  const { form } = useProfileForm()
  const sectorLabel = useSectorLabel()

  return (
    <div className="flex items-center gap-4 rounded-[12px] border border-[#ececec] bg-white p-5">
      {/* Company icon */}
      <div className="flex size-[64px] shrink-0 items-center justify-center rounded-[14px] bg-[#f3f6fd]">
        <AppIcon icon={BuildingIcon} size={32} className="text-primary" />
      </div>

      {/* Name + badge row, then tags */}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-[18px] font-medium leading-[1.6] text-neutral-900">
            {form.organizationName || t('companyProfile.title')}
          </p>
          <div className="flex shrink-0 items-center gap-2 rounded-[8px] bg-[#f4fcf7] px-3 py-1.5">
            <AppIcon icon={SuccessCircleIcon} size={16} className="shrink-0 text-[#26a65b]" />
            <p className="text-[13px] font-medium leading-[1.6] text-[#26a65b]">
              {t(`companyProfile.completedSteps.${incompleteKey}`)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {form.industries.map((s) => (
            <span
              key={s}
              className="rounded-[8px] bg-[#f3f6fd] px-3 py-1 text-[14px] font-light text-primary"
            >
              {sectorLabel(s)}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
