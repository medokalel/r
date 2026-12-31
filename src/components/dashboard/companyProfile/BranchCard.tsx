import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as Dialog from '@radix-ui/react-dialog'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Button } from '@/components/ui/Button'
import {
  AppIcon,
  MapPinIcon,
  PhoneIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
} from '@/components/icons'
import { useSectorLabel } from './CompanySummaryBanner'
import { LocationPicker } from '@/components/maps/LocationPicker'
import { cn } from '@/lib/utils'
import type { OrgBranch } from '@/lib/api/organizationProfileApi'

const phoneOf = (branch: OrgBranch) => (branch.phoneNumber ? `${branch.phoneCountryCode ?? ''}${branch.phoneNumber}` : '')
const locationOf = ({ latitude, longitude }: OrgBranch) => (latitude != null && longitude != null ? { lat: latitude, lng: longitude } : null)

/** Everything about one branch, with a map large enough to look around in. */
function BranchDetails({ branch, onClose }: { branch: OrgBranch; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const sectorLabel = useSectorLabel()
  const location = locationOf(branch)
  const rows: [label: string, value: string, ltr?: boolean][] = [
    [t('companyProfile.addBranch.registryLabel'), branch.commercialRegisterNumber ?? '', true],
    [t('companyProfile.addBranch.branchTypeLabel'), t(`companyProfile.addBranch.${branch.branchType === 'TEMPORARY' ? 'temporary' : 'permanent'}`)],
    [t('companyProfile.addBranch.managerLabel'), branch.branchManagerName ?? ''],
    [t('companyProfile.addBranch.phoneLabel'), phoneOf(branch), true],
    [t('companyProfile.addBranch.employeesLabel'), String(branch.employeeCount ?? 0)],
    [t('companyProfile.addBranch.sectorLabel'), (branch.industry ?? '').split(', ').filter(Boolean).map(sectorLabel).join(i18n.dir() === 'rtl' ? '، ' : ', ')],
    [t('companyProfile.addBranch.addressLabel'), branch.address ?? ''],
  ]
  return (
    <Dialog.Root open onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          dir={i18n.dir()}
          aria-describedby={undefined}
          className="fixed start-1/2 top-1/2 z-50 flex max-h-[90vh] w-[min(1080px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[16px] bg-white shadow-xl focus:outline-none rtl:translate-x-1/2"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#f0f0f0] px-6 py-4">
            <Dialog.Title className="min-w-0 break-words text-[22px] font-semibold leading-[1.6] text-neutral-900">{branch.branchName}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" aria-label={t('common.close')} className="flex size-10 shrink-0 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 hover:border-neutral-400 hover:text-neutral-700">
                <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </Dialog.Close>
          </div>
          <div className="grid gap-6 overflow-y-auto px-6 py-5 lg:grid-cols-[2fr_3fr]">
            <dl className="flex flex-col divide-y divide-neutral-100">
              {rows.map(([label, value, ltr]) => (
                <div key={label} className="py-3 first:pt-0">
                  <dt className="text-[13px] text-neutral-600">{label}</dt>
                  <dd className="mt-0.5 break-words text-[15px] font-medium text-neutral-900">{value ? <bdi dir={ltr ? 'ltr' : undefined}>{value}</bdi> : '—'}</dd>
                </div>
              ))}
            </dl>
            <div className="flex min-w-0 flex-col gap-3">
              {location ? <LocationPicker readOnly value={location} className="h-[300px] w-full lg:h-[460px]" /> : <p className="text-[14px] text-neutral-600">{t('map.noPlace')}</p>}
              {branch.googleMapUrl && (
                <a href={branch.googleMapUrl} target="_blank" rel="noreferrer" className="text-[14px] font-medium text-primary hover:underline">
                  {t('map.openInGoogle')}
                </a>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

interface BranchCardProps {
  branch: OrgBranch
  /** Left out where the branch can only be read. */
  onDelete?: (id: string) => void
  onEdit?: (branch: OrgBranch) => void
}

export function BranchCard({ branch, onDelete, onEdit }: BranchCardProps) {
  const { t } = useTranslation()
  const sectorLabel = useSectorLabel()
  const isPermanent = branch.branchType !== 'TEMPORARY'
  const sectors = branch.industry ? branch.industry.split(', ').filter(Boolean) : []
  const phone = phoneOf(branch)
  const [open, setOpen] = useState(false)
  const branchLocation = locationOf(branch)

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-[12px] border border-[#ececec] bg-white p-4">
      {/* Branch name + type badge at start, three-dots at end */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="text-[18px] font-medium leading-[1.6] text-neutral-900">{branch.branchName}</p>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[12px] font-medium leading-5',
              isPermanent ? 'bg-[#f4fcf7] text-[#26a65b]' : 'bg-[#fef3c7] text-[#d97706]'
            )}
          >
            {isPermanent ? t('companyProfile.addBranch.permanent') : t('companyProfile.addBranch.temporary')}
          </span>
        </div>
        {onDelete && <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="shrink-0 rounded p-1 text-neutral-400 hover:text-neutral-600 focus-visible:outline-none data-[state=open]:text-neutral-600"
              aria-label="more options"
            >
              <svg width="4" height="16" viewBox="0 0 4 20" fill="currentColor">
                <circle cx="2" cy="2" r="2"/><circle cx="2" cy="10" r="2"/><circle cx="2" cy="18" r="2"/>
              </svg>
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className="z-50 min-w-32 rounded-[var(--radius-sm)] border border-neutral-200 bg-white p-1 shadow-lg"
              sideOffset={4}
              align="end"
            >
              <DropdownMenu.Item
                onSelect={() => onDelete(branch.id)}
                className="flex cursor-pointer select-none items-center gap-2 rounded-[var(--radius-xs)] px-3 py-2 text-[14px] text-error-500 outline-none data-[highlighted]:bg-error-50"
              >
                <AppIcon icon={TrashIcon} size={16} className="shrink-0" />
                {t('common.delete')}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[12px] text-[#666]">{t('companyProfile.branchesCard.registryLabel')}</span>
        <span dir="ltr" className="whitespace-nowrap text-[14px] font-medium text-neutral-900">{branch.commercialRegisterNumber ? `# ${branch.commercialRegisterNumber}` : '—'}</span>
      </div>

      {/* Address — icon at start, text after */}
      <div className="flex items-center gap-1">
        <AppIcon icon={MapPinIcon} size={14} className="shrink-0 text-primary" />
        <span className="text-[12px] font-light text-[#666]">{branch.address || '—'}</span>
      </div>

      {branchLocation && <LocationPicker readOnly value={branchLocation} className="h-[140px] w-full" />}

      {/* Manager and phone — icons at start */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <AppIcon icon={UserIcon} size={14} className="text-neutral-700" />
          <span className="text-[12px] font-medium text-[#666]">{branch.branchManagerName || '—'}</span>
        </div>
        <div className="h-3 w-px bg-neutral-200" />
        <div className="flex items-center gap-1">
          <AppIcon icon={PhoneIcon} size={14} className="text-neutral-700" />
          <span dir="ltr" className="text-[12px] font-medium text-[#666]">{phone || '—'}</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <AppIcon icon={UsersIcon} size={14} className="text-neutral-700" />
        <span className="text-[12px] text-[#666]">{t('companyProfile.branchesCard.employeesLabel')}</span>
        <div className="h-3 w-px bg-neutral-200" />
        <span dir="ltr" className="text-[12px] font-medium text-neutral-900">{branch.employeeCount ?? 0}</span>
        <span className="text-[12px] text-neutral-900">{t('companyProfile.branchesCard.employeeUnit')}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {sectors.map((s) => (
          <span key={s} className="rounded-[8px] bg-[#f3f6fd] px-2 py-1 text-[12px] font-light text-primary">
            {sectorLabel(s)}
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2">
        {onEdit && (
          <Button type="button" variant="outline" className="flex-1" onClick={() => onEdit(branch)}>
            {t('companyProfile.branchesCard.edit')}
          </Button>
        )}
        <Button type="button" variant="outline" className="flex-1" onClick={() => setOpen(true)}>
          {t('companyProfile.branchesCard.view')}
        </Button>
      </div>
      {open && <BranchDetails branch={branch} onClose={() => setOpen(false)} />}
    </div>
  )
}
