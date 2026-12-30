import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useDirection } from '@/context/DirectionContext'
import { CabSidebarProvider } from '@/context/CabSidebarContext'
import { CabSidebar } from '@/components/dashboard/cab/CabSidebar'
import { CabMobileBottomNav, type ShellNavItem } from '@/components/dashboard/cab/CabMobileBottomNav'
import { markTourPending, TourProvider, type TourStepConfig } from '@/context/TourContext'
import { nextCabSection, skipCabTours } from '@/config/cabTourSequence'
import { cabRedirect } from '@/lib/subscription/access'
import { useCabAccess } from '@/lib/subscription/store'

interface CabLayoutProps {
  children: React.ReactNode
  className?: string
  /** Legacy prop from cab-workspace pages — ignored; main navbar is always used. */
  sidebarVariant?: string
  /** The tour of this page. Without one there is no tour button either. */
  tourId?: string
  tourSteps?: TourStepConfig[]
  /** Bump to remount the tour provider after resetting tour state. */
  tourSessionKey?: number
}

/** `items` replaces the CAB's menu (the Super Admin has its own). */
export function CabShell({ children, className, items }: { children: React.ReactNode; className?: string; items?: ShellNavItem[] }) {
  const { dir } = useDirection()
  return (
    <CabSidebarProvider>
      <div dir={dir} className={cn('flex min-h-screen bg-[#f9fafc]', className)}>
        <CabSidebar items={items} />
        <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip pb-16 md:pb-0">
          {children}
        </div>
        <CabMobileBottomNav items={items} />
      </div>
    </CabSidebarProvider>
  )
}

export function CabLayout({ children, className, tourId, tourSteps, tourSessionKey = 0 }: CabLayoutProps) {
  const navigate = useNavigate()
  const { access } = useCabAccess()
  const shell = <CabShell className={className}>{children}</CabShell>
  if (!tourId || !tourSteps) return shell

  const next = nextCabSection(tourId, (route) => !access || !cabRedirect(access, route))
  return (
    <TourProvider
      key={tourSessionKey}
      tourId={tourId}
      steps={tourSteps}
      hasNextSection={Boolean(next)}
      onComplete={() => {
        if (!next) return
        markTourPending(next.tourId)
        navigate(next.route)
      }}
      onSkip={skipCabTours}
    >
      {shell}
    </TourProvider>
  )
}
