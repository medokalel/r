import { useTranslation } from 'react-i18next'
import { setTourStatus, type TourStepConfig } from '@/context/TourContext'

/** Guided stops per onboarding screen; each id is a <SetupTourStop id> on that screen. */
export const CAB_SETUP_TOUR_STOPS: Record<string, string[]> = {
  profile: ['progress', 'names', 'activity', 'registration', 'footer'],
  locations: ['office', 'time', 'branches'],
  accreditationStatus: ['options'],
  accreditationRecords: ['tabs', 'details', 'file'],
  schemes: ['list', 'custom', 'services', 'market'],
  scope: ['link', 'upload'],
  marks: ['logo', 'certificateMarks', 'accreditation', 'use'],
  certificate: ['scheme', 'number', 'template', 'signatory', 'display'],
  review: ['footer'],
}

export const cabSetupTourId = (screen: string) => `cab-setup-${screen}`

/** "Skip tour" means the whole onboarding, not only this screen. The ? in the header starts it again. */
export function skipCabSetupTours(): void {
  for (const screen of Object.keys(CAB_SETUP_TOUR_STOPS)) setTourStatus(cabSetupTourId(screen), 'skipped')
}

export function useCabSetupTourSteps(screen: string): TourStepConfig[] {
  const { t } = useTranslation()
  const stops = CAB_SETUP_TOUR_STOPS[screen] ?? []
  return stops.map((id, index) => ({
    id,
    step: index + 1,
    totalSteps: stops.length,
    title: t(`cab.setup.tour.${screen}.${id}.title`),
    description: t(`cab.setup.tour.${screen}.${id}.text`),
    side: id === 'footer' ? 'top' : 'bottom',
    align: 'start',
  }))
}
