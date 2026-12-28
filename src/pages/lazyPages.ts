import { lazy, type ComponentType } from 'react'

function lazyNamed(importer: () => Promise<Record<string, unknown>>, exportName: string) {
  return lazy(async () => {
    const mod = await importer()
    return { default: mod[exportName] as ComponentType }
  })
}

export const LoginPage = lazyNamed(() => import('@/pages/LoginPage'), 'LoginPage')
export const RegisterPage = lazyNamed(() => import('@/pages/RegisterPage'), 'RegisterPage')
export const AcceptInvitePage = lazyNamed(() => import('@/pages/AcceptInvitePage'), 'AcceptInvitePage')
export const ForgotPasswordPage = lazyNamed(() => import('@/pages/ForgotPasswordPage'), 'ForgotPasswordPage')
export const VerifyCertificatePage = lazyNamed(() => import('@/pages/VerifyCertificatePage'), 'VerifyCertificatePage')
export const PrivacyPolicyPage = lazyNamed(() => import('@/pages/PrivacyPolicyPage'), 'PrivacyPolicyPage')
export const WorkspacePage = lazyNamed(() => import('@/pages/WorkspacePage'), 'WorkspacePage')
export const CabDashboardPage = lazyNamed(() => import('@/pages/CabDashboardPage'), 'CabDashboardPage')
export const CabApplicationRegisterPage = lazyNamed(
  () => import('@/pages/CabApplicationRegisterPage'),
  'CabApplicationRegisterPage',
)
export const CabApplicationSubmissionPage = lazyNamed(
  () => import('@/pages/CabApplicationSubmissionPage'),
  'CabApplicationSubmissionPage',
)
export const CabCompanyProfilePage = lazyNamed(() => import('@/pages/CabCompanyProfilePage'), 'CabCompanyProfilePage')
export const CabSettingsPage = lazyNamed(() => import('@/pages/CabSettingsPage'), 'CabSettingsPage')
export const CabActivityLogPage = lazyNamed(() => import('@/pages/CabActivityLogPage'), 'CabActivityLogPage')
export const CabTravelPolicyPage = lazyNamed(() => import('@/pages/CabTravelPolicyPage'), 'CabTravelPolicyPage')
export const CabSsoSettingsPage = lazyNamed(() => import('@/pages/CabSsoSettingsPage'), 'CabSsoSettingsPage')
export const CabSubscriptionPage = lazyNamed(() => import('@/pages/CabSubscriptionPage'), 'CabSubscriptionPage')
export const CabPlanPage = lazyNamed(() => import('@/pages/CabPlanPage'), 'CabPlanPage')
export const CabTeamLimitPage = lazyNamed(() => import('@/pages/CabTeamLimitPage'), 'CabTeamLimitPage')
export const SuperAdminSubscriptionsPage = lazyNamed(() => import('@/pages/SuperAdminSubscriptionsPage'), 'SuperAdminSubscriptionsPage')
export const SuperAdminInvoicesPage = lazyNamed(() => import('@/pages/SuperAdminInvoicesPage'), 'SuperAdminInvoicesPage')
export const SuperAdminPlansPage = lazyNamed(() => import('@/pages/SuperAdminPlansPage'), 'SuperAdminPlansPage')
export const CabAuditChecklistsPage = lazyNamed(() => import('@/pages/CabAuditChecklistsPage'), 'CabAuditChecklistsPage')
export const CabDataMigrationPage = lazyNamed(() => import('@/pages/CabDataMigrationPage'), 'CabDataMigrationPage')
export const AbDashboardPage = lazyNamed(() => import('@/pages/AbDashboardPage'), 'AbDashboardPage')
export const OnboardingPage = lazyNamed(() => import('@/pages/OnboardingPage'), 'OnboardingPage')
export const CabOnboardingPage = lazyNamed(() => import('@/pages/CabOnboardingPage'), 'CabOnboardingPage')
export const AbOnboardingPage = lazyNamed(() => import('@/pages/AbOnboardingPage'), 'AbOnboardingPage')
export const AuditeeOnboardingPage = lazyNamed(() => import('@/pages/AuditeeOnboardingPage'), 'AuditeeOnboardingPage')
export const ClientRegistrationPage = lazyNamed(() => import('@/pages/ClientRegistrationPage'), 'ClientRegistrationPage')
export const CabClientCompanyProfilePage = lazyNamed(
  () => import('@/pages/CabClientCompanyProfilePage'),
  'CabClientCompanyProfilePage',
)
export const CabClientsPage = lazyNamed(() => import('@/pages/CabClientsPage'), 'CabClientsPage')
export const ClientRegisterPage = lazyNamed(() => import('@/pages/ClientRegisterPage'), 'ClientRegisterPage')
export const ClientFindingsPage = lazyNamed(() => import('@/pages/ClientFindingsPage'), 'ClientFindingsPage')
export const ClientCertificatesPage = lazyNamed(
  () => import('@/pages/ClientCertificatesPage'),
  'ClientCertificatesPage',
)
export const ClientCertificateDetailsPage = lazyNamed(
  () => import('@/pages/ClientCertificateDetailsPage'),
  'ClientCertificateDetailsPage',
)
export const ClientFindingResponsePage = lazyNamed(
  () => import('@/pages/ClientFindingResponsePage'),
  'ClientFindingResponsePage',
)
export const DashboardActivitiesPage = lazyNamed(
  () => import('@/pages/DashboardActivitiesPage'),
  'DashboardActivitiesPage',
)
export const ClientAgreementsPage = lazyNamed(
  () => import('@/pages/ClientAgreementsPage'),
  'ClientAgreementsPage',
)
export const ClientAuditsPage = lazyNamed(() => import('@/pages/ClientAuditsPage'), 'ClientAuditsPage')
export const ClientAuditPlanPage = lazyNamed(
  () => import('@/pages/ClientAuditPlanPage'),
  'ClientAuditPlanPage',
)
export const ClientAuditReportPage = lazyNamed(
  () => import('@/pages/ClientAuditReportPage'),
  'ClientAuditReportPage',
)
export const ClientQuotationsPage = lazyNamed(
  () => import('@/pages/ClientQuotationsPage'),
  'ClientQuotationsPage',
)
export const ClientUnavailablePage = lazy(async () => {
  const mod = await import('@/pages/ClientUnavailablePage')
  return { default: mod.ClientUnavailablePage }
})
export const ClientQuotationDetailPage = lazyNamed(
  () => import('@/pages/ClientQuotationDetailPage'),
  'ClientQuotationDetailPage',
)
export const CabClientDetailsPage = lazyNamed(() => import('@/pages/CabClientDetailsPage'), 'CabClientDetailsPage')
export const ApplicationDraftPage = lazyNamed(() => import('@/pages/ApplicationDraftPage'), 'ApplicationDraftPage')
export const AddSitePage = lazyNamed(() => import('@/pages/AddSitePage'), 'AddSitePage')
export const ApplyMultiSiteRulePage = lazyNamed(() => import('@/pages/ApplyMultiSiteRulePage'), 'ApplyMultiSiteRulePage')
export const CabMultiSiteRulePreviewPage = lazyNamed(
  () => import('@/pages/CabMultiSiteRulePreviewPage'),
  'CabMultiSiteRulePreviewPage',
)
export const CabApplicationReceiptPage = lazyNamed(
  () => import('@/pages/CabApplicationReceiptPage'),
  'CabApplicationReceiptPage',
)
export const CabApplicationReviewPage = lazyNamed(
  () => import('@/pages/CabApplicationReviewPage'),
  'CabApplicationReviewPage',
)
export const CabContactsListPage = lazyNamed(() => import('@/pages/CabContactsListPage'), 'CabContactsListPage')
export const CabAddContactPage = lazyNamed(() => import('@/pages/CabAddContactPage'), 'CabAddContactPage')
export const CabApplicationInformationRequiredPage = lazyNamed(
  () => import('@/pages/CabApplicationInformationRequiredPage'),
  'CabApplicationInformationRequiredPage',
)
export const CabApplicationTechnicalFeasibilityPage = lazyNamed(
  () => import('@/pages/CabApplicationTechnicalFeasibilityPage'),
  'CabApplicationTechnicalFeasibilityPage',
)
export const CabApplicationQuotationPage = lazyNamed(
  () => import('@/pages/CabApplicationQuotationPage'),
  'CabApplicationQuotationPage',
)
export const CabQuotationsPage = lazyNamed(
  () => import('@/pages/CabQuotationsPage'),
  'CabQuotationsPage',
)
export const CabOfferRegisterPage = lazyNamed(() => import('@/pages/CabOfferRegisterPage'), 'CabOfferRegisterPage')
export const CabCreateOfferPage = lazyNamed(() => import('@/pages/CabCreateOfferPage'), 'CabCreateOfferPage')
export const CabInvoiceRegisterPage = lazyNamed(() => import('@/pages/CabInvoiceRegisterPage'), 'CabInvoiceRegisterPage')
export const CabInvoiceDetailsPage = lazyNamed(() => import('@/pages/CabInvoiceDetailsPage'), 'CabInvoiceDetailsPage')
export const CabAuditSchedulePage = lazyNamed(() => import('@/pages/CabAuditSchedulePage'), 'CabAuditSchedulePage')
export const CabNewAuditPlanPage = lazyNamed(() => import('@/pages/CabNewAuditPlanPage'), 'CabNewAuditPlanPage')
export const CabBuildAuditPlanPage = lazyNamed(() => import('@/pages/CabBuildAuditPlanPage'), 'CabBuildAuditPlanPage')
export const CabAuditExecutionListPage = lazyNamed(() => import('@/pages/CabAuditExecutionListPage'), 'CabAuditExecutionListPage')
export const CabAuditExecutionPage = lazyNamed(() => import('@/pages/CabAuditExecutionPage'), 'CabAuditExecutionPage')
export const CabStageReportPage = lazyNamed(() => import('@/pages/CabStageReportPage'), 'CabStageReportPage')
export const CabAuditReportingAuditPage = lazyNamed(() => import('@/pages/CabAuditReportingAuditPage'), 'CabAuditReportingAuditPage')
export const CabAuditReportingPage = lazyNamed(() => import('@/pages/CabAuditReportingPage'), 'CabAuditReportingPage')
export const CabAddFindingPage = lazyNamed(() => import('@/pages/CabAddFindingPage'), 'CabAddFindingPage')
export const CabDecisionQueuePage = lazyNamed(() => import('@/pages/CabDecisionQueuePage'), 'CabDecisionQueuePage')
export const CabDecisionDetailsPage = lazyNamed(() => import('@/pages/CabDecisionDetailsPage'), 'CabDecisionDetailsPage')
export const CabPersonnelRegisterPage = lazyNamed(
  () => import('@/pages/CabPersonnelRegisterPage'),
  'CabPersonnelRegisterPage',
)
export const CabCompetenceEvaluationPage = lazyNamed(
  () => import('@/pages/CabCompetenceEvaluationPage'),
  'CabCompetenceEvaluationPage',
)
export const CabImpartialityRegisterPage = lazyNamed(
  () => import('@/pages/CabImpartialityRegisterPage'),
  'CabImpartialityRegisterPage',
)
export const CabTeamAvailabilityPage = lazyNamed(
  () => import('@/pages/CabTeamAvailabilityPage'),
  'CabTeamAvailabilityPage',
)
export const PortalHomePage = lazyNamed(() => import('@/pages/portal/PortalHomePage'), 'PortalHomePage')
export const PortalCompanyProfilePage = lazyNamed(
  () => import('@/pages/portal/PortalCompanyProfilePage'),
  'PortalCompanyProfilePage',
)
export const CabCertificationCyclesPage = lazyNamed(
  () => import('@/pages/CabCertificationCyclesPage'),
  'CabCertificationCyclesPage',
)
export const CabManageCertificationCyclePage = lazyNamed(
  () => import('@/pages/CabManageCertificationCyclePage'),
  'CabManageCertificationCyclePage',
)
export const CabNonconformitiesPage = lazyNamed(() => import('@/pages/CabNonconformitiesPage'), 'CabNonconformitiesPage')
export const CabNonconformityDetailPage = lazyNamed(
  () => import('@/pages/CabNonconformityDetailPage'),
  'CabNonconformityDetailPage',
)
export const CabNonconformityResponsePage = lazyNamed(
  () => import('@/pages/CabNonconformityResponsePage'),
  'CabNonconformityResponsePage',
)
export const CabCertificateRegisterPage = lazyNamed(
  () => import('@/pages/CabCertificateRegisterPage'),
  'CabCertificateRegisterPage',
)
export const CabPrepareCertificatePage = lazyNamed(
  () => import('@/pages/CabPrepareCertificatePage'),
  'CabPrepareCertificatePage',
)
export const CertificationRequestFormPage = lazyNamed(
  () => import('@/pages/CertificationRequestFormPage'),
  'CertificationRequestFormPage',
)
export const CertificationRequestsPage = lazyNamed(
  () => import('@/pages/CertificationRequestsPage'),
  'CertificationRequestsPage',
)
export const CompanyProfilePage = lazyNamed(() => import('@/pages/CompanyProfilePage'), 'CompanyProfilePage')
export const ClientSettingsPage = lazyNamed(() => import('@/pages/ClientSettingsPage'), 'ClientSettingsPage')
export const DashboardPage = lazyNamed(() => import('@/pages/DashboardPage'), 'DashboardPage')
export const DashboardTasksPage = lazyNamed(() => import('@/pages/DashboardTasksPage'), 'DashboardTasksPage')
export const UsersPage = lazyNamed(() => import('@/pages/UsersPage'), 'UsersPage')
export const DigitalWalletPage = lazyNamed(() => import('@/pages/DigitalWalletPage'), 'DigitalWalletPage')
export const PeriodicVisitsPage = lazyNamed(() => import('@/pages/PeriodicVisitsPage'), 'PeriodicVisitsPage')
export const InvoicesPage = lazyNamed(() => import('@/pages/InvoicesPage'), 'InvoicesPage')
export const ClientAgreementDetailsPage = lazyNamed(
  () => import('@/pages/ClientAgreementDetailsPage'),
  'ClientAgreementDetailsPage',
)

export const CabPersonnelProfilePage = lazyNamed(() => import('@/pages/CabPersonnelProfilePage'), 'CabPersonnelProfilePage')
export const CabSalesHubPage = lazyNamed(() => import('@/pages/CabSalesHubPage'), 'CabSalesHubPage')

export const CabAddLeadPage = lazyNamed(() => import('@/pages/CabAddLeadPage'), 'CabAddLeadPage')
export const CabAgreementTermsPage = lazyNamed(() => import('@/pages/CabAgreementTermsPage'), 'CabAgreementTermsPage')
export const CabCertificationAgreementsPage = lazyNamed(() => import('@/pages/CabCertificationAgreementsPage'), 'CabCertificationAgreementsPage')
export const CabCertificationAgreementDetailsPage = lazyNamed(() => import('@/pages/CabCertificationAgreementDetailsPage'), 'CabCertificationAgreementDetailsPage')
export const CabCertificationAgreementEditPage = lazyNamed(() => import('@/pages/CabCertificationAgreementEditPage'), 'CabCertificationAgreementEditPage')
export const CabCertificationAgreementCountersignPage = lazyNamed(() => import('@/pages/CabCertificationAgreementCountersignPage'), 'CabCertificationAgreementCountersignPage')
