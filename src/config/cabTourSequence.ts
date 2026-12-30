import { getTourStatusKey, markTourPending, setTourStatus } from '@/context/TourContext'
import { ROUTES } from '@/lib/routes'

/** The sections the guided tour walks through, in the order of the menu. The last one ends it. */
const SECTIONS = [
  { tourId: 'cab-application-register', route: ROUTES.cabApplicationRegister },
  { tourId: 'cab-audit-clients', route: ROUTES.cabAuditClients },
  { tourId: 'invoices-register-tour', route: ROUTES.cabInvoices },
  { tourId: 'audit-schedule-tour', route: ROUTES.cabAuditPlanning },
  { tourId: 'cab-audit-reporting', route: ROUTES.cabAuditReporting },
  { tourId: 'cab-decisions-queue', route: ROUTES.cabDecisions },
  { tourId: 'cab-certificate-register', route: ROUTES.cabCertificates },
  { tourId: 'cab-nonconformities', route: ROUTES.cabNonconformities },
  { tourId: 'cab-certification-cycles', route: ROUTES.cabCertificationCycles },
  { tourId: 'personnel-register-tour', route: ROUTES.cabCompetence },
  { tourId: 'cab-dashboard', route: ROUTES.cabDashboard },
]

/** Pages inside a section: their tour ends on the page. */
const PAGE_TOURS = [
  'cab-client-registration',
  'cab-client-details',
  'cab-client-company-profile',
  'cab-application-draft',
  'cab-application-receipt',
  'cab-application-review',
  'cab-application-information-required',
  'cab-application-technical-feasibility',
  'cab-quotation-approval',
  'invoice-details-tour',
  'cab-build-audit-plan',
  'cab-decision-details',
  'cab-prepare-certificate',
  'cab-nonconformity-response',
  'cab-manage-certification-cycle',
  'personnel-profile-tour',
  'competence-evaluation-tour',
  'cab-company-profile',
  'cab-contacts-list',
  'cab-add-contact',
  'cab-offers-register',
  'cab-create-offer',
]
const ALL_TOURS = [...SECTIONS.map((section) => section.tourId), ...PAGE_TOURS]

/** The section after this one that the signed-in person may open; none after the last and on the pages inside a section. */
export function nextCabSection(tourId: string, mayOpen: (route: string) => boolean) {
  const at = SECTIONS.findIndex((section) => section.tourId === tourId)
  return at < 0 ? undefined : SECTIONS.slice(at + 1).find((section) => mayOpen(section.route))
}

/** Call when CAB onboarding finishes so the applications tour auto-starts on first visit. */
export const markCabWorkflowTourPending = () => markTourPending(SECTIONS[0].tourId)

/** Every tour starts by itself again. */
export function resetCabWorkflowTour(): void {
  for (const tourId of ALL_TOURS) localStorage.removeItem(getTourStatusKey(tourId))
}

/** "Skip tour" means all of them; the button in the header starts the one of the page again. */
export function skipCabTours(): void {
  for (const tourId of ALL_TOURS) setTourStatus(tourId, 'skipped')
}
