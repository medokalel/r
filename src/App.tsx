import { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { ClientPortalGate } from "@/components/auth/ClientPortalGate";
import { RequireAuthOrPendingRegistration } from "@/components/auth/RequireAuthOrPendingRegistration";
import { RequireCabOnboarded } from "@/components/auth/RequireCabOnboarded";
import { RequireAbDashboard } from "@/components/auth/RequireAbDashboard";
import { RequireAbOnboarded } from "@/components/auth/RequireAbOnboarded";
import { RedirectAbFromGenericDashboard } from "@/components/auth/RedirectAbFromGenericDashboard";
import { RequireAuditeeOnboarded } from "@/components/auth/RequireAuditeeOnboarded";
import { DirectionProvider } from "@/context/DirectionContext";
import { CabSidebarProvider } from "@/context/CabSidebarContext";
import { PageLoadingSkeleton, RouteSkeletonOverlay } from "@/components/routing/PageLoadingSkeleton";
import { PLAN_PAGE, SUPER_ADMIN_HOME, SUPER_ADMIN_INVOICES, SUPER_ADMIN_PLANS, TEAM_PAGE } from "@/lib/subscription/access";
import { ScrollToTop } from "@/components/routing/ScrollToTop";
import { ValidationFocus } from "@/components/routing/ValidationFocus";
import { Toaster } from "@/components/ui/Toaster";
import {
  LoginPage,
  RegisterPage,
  AcceptInvitePage,
  ForgotPasswordPage,
  PrivacyPolicyPage,
  VerifyCertificatePage,
  WorkspacePage,
  CabDashboardPage,
  CabApplicationRegisterPage,
  CabApplicationSubmissionPage,
  CabCompanyProfilePage,
  CabSettingsPage,
  CabActivityLogPage,
  CabTravelPolicyPage,
  CabSsoSettingsPage,
  CabPlanPage,
  CabTeamLimitPage,
  SuperAdminInvoicesPage,
  SuperAdminPlansPage,
  SuperAdminSubscriptionsPage,
  CabSubscriptionPage,
  CabAuditChecklistsPage,
  CabDataMigrationPage,
  AbDashboardPage,
  OnboardingPage,
  CabOnboardingPage,
  AbOnboardingPage,
  AuditeeOnboardingPage,
  ClientRegistrationPage,
  CabClientCompanyProfilePage,
  CabClientsPage,
  ClientRegisterPage,
  CabClientDetailsPage,
  ApplicationDraftPage,
  AddSitePage,
  ApplyMultiSiteRulePage,
  CabMultiSiteRulePreviewPage,
  CabApplicationReceiptPage,
  CabApplicationReviewPage,
  CabContactsListPage,
  CabAddContactPage,
  CabApplicationInformationRequiredPage,
  CabApplicationTechnicalFeasibilityPage,
  CabApplicationQuotationPage,
  CabQuotationsPage,
  CabOfferRegisterPage,
  CabCreateOfferPage,
  CabInvoiceRegisterPage,
  CabInvoiceDetailsPage,
  CabAuditSchedulePage,
  CabNewAuditPlanPage,
  CabBuildAuditPlanPage,
  CabAuditExecutionListPage,
  CabAuditExecutionPage,
  CabAuditReportingPage,
  CabAuditReportingAuditPage,
  CabStageReportPage,
  CabAddFindingPage,
  CabDecisionQueuePage,
  CabDecisionDetailsPage,
  CabPersonnelRegisterPage,
  CabPersonnelProfilePage,
  CabCompetenceEvaluationPage,
  CabImpartialityRegisterPage,
  CabTeamAvailabilityPage,
  PortalHomePage,
  PortalCompanyProfilePage,
  CabCertificationCyclesPage,
  CabManageCertificationCyclePage,
  CabNonconformitiesPage,
  CabNonconformityDetailPage,
  CabNonconformityResponsePage,
  CabCertificateRegisterPage,
  CabPrepareCertificatePage,
  CabSalesHubPage,
  CabAddLeadPage,
  CabAgreementTermsPage,
  CabCertificationAgreementsPage,
  CabCertificationAgreementDetailsPage,
  CabCertificationAgreementEditPage,
  CabCertificationAgreementCountersignPage,
  CertificationRequestFormPage,
  CertificationRequestsPage,
  CompanyProfilePage,
  ClientSettingsPage,
  DashboardPage,
  DashboardTasksPage,
  ClientAgreementsPage,
  ClientAgreementDetailsPage,
  DashboardActivitiesPage,
  ClientFindingsPage,
  ClientFindingResponsePage,
  ClientCertificatesPage,
  ClientCertificateDetailsPage,
  ClientAuditsPage,
  ClientAuditPlanPage,
  ClientAuditReportPage,
  ClientQuotationsPage,
  ClientQuotationDetailPage,
  ClientUnavailablePage,
  UsersPage,
  DigitalWalletPage,
  PeriodicVisitsPage,
  InvoicesPage,
} from "@/pages/lazyPages";
import {
  getAuthSession,
  getAuthToken,
  getPostLoginRedirect,
  isAuditClientSession,
} from "@/lib/authStorage";
import { LEGACY_DASHBOARD_PATH, ROUTES, cabApplicationQuotationPath, clientQuotationPath } from "@/lib/routes";

// Client "Quotations" are now called "Offers" (/offers); keep the old addresses working.
function LegacyClientQuotationRedirect() {
  const { quotationId } = useParams();
  return <Navigate to={quotationId ? clientQuotationPath(quotationId) : ROUTES.quotations} replace />;
}

// The quotation lifecycle (issue / accept / reject) now lives on the quotation page itself.
function QuotationApprovalRedirect() {
  const { applicationId } = useParams();
  return <Navigate to={cabApplicationQuotationPath(applicationId)} replace />;
}

// Unknown addresses: an Audit Client sees an honest "not available" page, everyone else keeps the old redirect.
function NotFoundRoute() {
  if (getAuthToken() && isAuditClientSession()) return <ClientUnavailablePage section="notFound" />;
  return <HomeRedirect />;
}

function HomeRedirect() {
  const session = getAuthSession();
  const target =
    getAuthToken() && session ? getPostLoginRedirect(session) : ROUTES.login;
  return <Navigate to={target} replace />;
}

export default function App() {
  return (
      <DirectionProvider>
        <Toaster />
        <BrowserRouter>
          <ScrollToTop />
          <ValidationFocus />
          <CabSidebarProvider>
          <RouteSkeletonOverlay>
          <Suspense fallback={<PageLoadingSkeleton />}>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
              <Route path={ROUTES.login} element={<LoginPage />} />
              <Route path={ROUTES.register} element={<RegisterPage />} />
              <Route
                path={ROUTES.forgotPassword}
                element={<ForgotPasswordPage />}
              />
              <Route path={ROUTES.acceptInvite} element={<AcceptInvitePage />} />
              <Route
                path={ROUTES.privacyPolicy}
                element={<PrivacyPolicyPage />}
              />

              <Route path="/verify/:certificateNumber" element={<VerifyCertificatePage />} />

              <Route
                path={ROUTES.workspace}
                element={
                  <RequireAuth>
                    <WorkspacePage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabWorkspace}
                element={<Navigate to={ROUTES.workspace} replace />}
              />

              <Route
                path={ROUTES.cabDashboard}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabDashboardPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCompanyProfile}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCompanyProfilePage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabSettings}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabSettingsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route path={ROUTES.cabActivityLog} element={<RequireAuth><RequireCabOnboarded><CabActivityLogPage /></RequireCabOnboarded></RequireAuth>} />
              <Route
                path={ROUTES.cabTravelPolicy}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabTravelPolicyPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route path={PLAN_PAGE} element={<RequireAuth><CabPlanPage /></RequireAuth>} />
              <Route path={TEAM_PAGE} element={<RequireAuth><CabTeamLimitPage /></RequireAuth>} />
              <Route path={SUPER_ADMIN_HOME} element={<RequireAuth><SuperAdminSubscriptionsPage /></RequireAuth>} />
              <Route path={SUPER_ADMIN_PLANS} element={<RequireAuth><SuperAdminPlansPage /></RequireAuth>} />
              <Route path={SUPER_ADMIN_INVOICES} element={<RequireAuth><SuperAdminInvoicesPage /></RequireAuth>} />
              <Route
                path={ROUTES.cabSubscription}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabSubscriptionPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabSso}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabSsoSettingsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditChecklists}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabAuditChecklistsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              {/* NEW: data migration hub */}
              <Route
                path={ROUTES.cabDataMigration}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabDataMigrationPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.abDashboard}
                element={
                  <RequireAuth>
                    <RequireAbDashboard>
                      <AbDashboardPage />
                    </RequireAbDashboard>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.onboarding}
                element={
                  <RequireAuthOrPendingRegistration>
                    <OnboardingPage />
                  </RequireAuthOrPendingRegistration>
                }
              />
              <Route
                path={ROUTES.cabOnboarding}
                element={
                  <RequireAuth>
                    <CabOnboardingPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.abOnboarding}
                element={
                  <RequireAuth>
                    <AbOnboardingPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.auditeeOnboarding}
                element={
                  <RequireAuth>
                    <AuditeeOnboardingPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabApplicationRegister}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabApplicationRegisterPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabApplicationSubmission}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabApplicationSubmissionPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/clients"
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabClientsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditClients}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <ClientRegisterPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/clients/new"
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <ClientRegistrationPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/clients/:clientId/edit"
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <ClientRegistrationPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/clients/:clientId/profile"
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabClientCompanyProfilePage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/clients/:clientId"
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabClientDetailsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/draft"
                element={
                  <RequireAuth>
                    <ApplicationDraftPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/draft/sites/new"
                element={
                  <RequireAuth>
                    <AddSitePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/draft/sites/multi-site-rule"
                element={
                  <RequireAuth>
                    <ApplyMultiSiteRulePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/draft/sites/multi-site-rule/preview"
                element={
                  <RequireAuth>
                    <CabMultiSiteRulePreviewPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/review-queue"
                element={
                  <RequireAuth>
                    <Navigate to={ROUTES.cabApplicationRegister} replace />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/contacts"
                element={
                  <RequireAuth>
                    <CabContactsListPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/contacts/new"
                element={
                  <RequireAuth>
                    <CabAddContactPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/receipt"
                element={
                  <RequireAuth>
                    <CabApplicationReceiptPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/:applicationId/receipt"
                element={
                  <RequireAuth>
                    <CabApplicationReceiptPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/review"
                element={
                  <RequireAuth>
                    <CabApplicationReviewPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/:applicationId/review"
                element={
                  <RequireAuth>
                    <CabApplicationReviewPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/information-required"
                element={
                  <RequireAuth>
                    <CabApplicationInformationRequiredPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/:applicationId/information-required"
                element={
                  <RequireAuth>
                    <CabApplicationInformationRequiredPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/technical-feasibility"
                element={
                  <RequireAuth>
                    <CabApplicationTechnicalFeasibilityPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/:applicationId/technical-feasibility"
                element={
                  <RequireAuth>
                    <CabApplicationTechnicalFeasibilityPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/quotation"
                element={
                  <RequireAuth>
                    <CabApplicationQuotationPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/applications/:applicationId/quotation"
                element={
                  <RequireAuth>
                    <CabApplicationQuotationPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabQuotationApproval}
                element={
                  <RequireAuth>
                    <CabQuotationsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/cab/quotations/:applicationId/approval"
                element={
                  <RequireAuth>
                    <QuotationApprovalRedirect />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabOffers}
                element={
                  <RequireAuth>
                    <CabOfferRegisterPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabOfferNew}
                element={
                  <RequireAuth>
                    <CabCreateOfferPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabInvoices}
                element={
                  <RequireAuth>
                    <CabInvoiceRegisterPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabInvoiceDetails}
                element={
                  <RequireAuth>
                    <CabInvoiceDetailsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditPlanning}
                element={
                  <RequireAuth>
                    <CabAuditSchedulePage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditSchedule}
                element={
                  <RequireAuth>
                    <CabAuditSchedulePage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabBuildAuditPlan}
                element={
                  <RequireAuth>
                    <CabBuildAuditPlanPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditPlanNew}
                element={
                  <RequireAuth>
                    <CabNewAuditPlanPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditExecutionList}
                element={
                  <RequireAuth>
                    <CabAuditExecutionListPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditExecution}
                element={
                  <RequireAuth>
                    <CabAuditExecutionPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabStageReport}
                element={
                  <RequireAuth>
                    <CabStageReportPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditReporting}
                element={
                  <RequireAuth>
                    <CabAuditReportingPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditWorkspace}
                element={
                  <RequireAuth>
                    <CabAuditReportingPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAuditReportingAudit}
                element={
                  <RequireAuth>
                    <CabAuditReportingAuditPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAddFinding}
                element={
                  <RequireAuth>
                    <CabAddFindingPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabNonconformities}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabNonconformitiesPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabNonconformityDetail}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabNonconformityDetailPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabNonconformityResponse}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabNonconformityResponsePage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCertificates}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCertificateRegisterPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabPrepareCertificate}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabPrepareCertificatePage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabSalesHub}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabSalesHubPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabSalesHubNew}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabAddLeadPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabSalesHubEdit}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabAddLeadPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabAgreementTerms}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabAgreementTermsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCertificationAgreements}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCertificationAgreementsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCertificationAgreementDetails}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCertificationAgreementDetailsPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCertificationAgreementEdit}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCertificationAgreementEditPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCertificationAgreementCountersign}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCertificationAgreementCountersignPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabDecisions}
                element={
                  <RequireAuth>
                    <CabDecisionQueuePage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabDecisionDetails}
                element={
                  <RequireAuth>
                    <CabDecisionDetailsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCertificationClient}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCertificationCyclesPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCertificationCycles}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCertificationCyclesPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabManageCertificationCycle}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabManageCertificationCyclePage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCompetence}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabPersonnelRegisterPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabImpartiality}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabImpartialityRegisterPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabTeamAvailability}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabTeamAvailabilityPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabPersonnelNew}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabPersonnelProfilePage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabPersonnelEdit}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabPersonnelProfilePage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.cabCompetenceEvaluation}
                element={
                  <RequireAuth>
                    <RequireCabOnboarded>
                      <CabCompetenceEvaluationPage />
                    </RequireCabOnboarded>
                  </RequireAuth>
                }
              />
            <Route
                path={ROUTES.dashboard}
              element={
                <RequireAuth>
                    <RequireAbOnboarded>
                      <RedirectAbFromGenericDashboard>
                        <RequireAuditeeOnboarded>
                  <DashboardPage />
                        </RequireAuditeeOnboarded>
                      </RedirectAbFromGenericDashboard>
                    </RequireAbOnboarded>
                </RequireAuth>
              }
            />
            <Route
                path={LEGACY_DASHBOARD_PATH}
                element={<Navigate to={ROUTES.dashboard} replace />}
              />
              <Route
                path={ROUTES.certificationRequestNew}
              element={
                <RequireAuth>
                  <CertificationRequestFormPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.certificationRequests}
              element={
                <RequireAuth>
                  <CertificationRequestsPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.dashboardTasks}
              element={
                <RequireAuth>
                  <DashboardTasksPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.dashboardActivities}
              element={
                <RequireAuth>
                  <DashboardActivitiesPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.settings}
              element={
                <RequireAuth>
                  <ClientSettingsPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.companyProfile}
              element={
                <RequireAuth>
                  <CompanyProfilePage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.users}
              element={
                <RequireAuth>
                  <UsersPage />
                </RequireAuth>
              }
            />
              <Route
                path={ROUTES.wallet}
                element={
                  <RequireAuth>
                    <DigitalWalletPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.periodicVisits}
                element={
                  <RequireAuth>
                    <PeriodicVisitsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.invoices}
                element={
                  <RequireAuth>
                    <InvoicesPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.agreements}
                element={
                  <RequireAuth>
                    <ClientAgreementsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.agreementDetails}
                element={
                  <RequireAuth>
                    <ClientAgreementDetailsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.findings}
              element={
                <RequireAuth>
                  <ClientFindingsPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.findingDetails}
              element={
                <RequireAuth>
                  <ClientFindingResponsePage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.certificates}
              element={
                <RequireAuth>
                  <ClientCertificatesPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.certificateDetails}
              element={
                <RequireAuth>
                  <ClientCertificateDetailsPage />
                </RequireAuth>
              }
            />
            <Route
                path={ROUTES.audits}
                element={
                  <RequireAuth>
                    <ClientAuditsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.auditPlanDetails}
                element={
                  <RequireAuth>
                    <ClientAuditPlanPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.auditReport}
                element={
                  <RequireAuth>
                    <ClientAuditReportPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.quotations}
                element={
                  <RequireAuth>
                    <ClientQuotationsPage />
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.quotationDetails}
                element={
                  <RequireAuth>
                    <ClientQuotationDetailPage />
                  </RequireAuth>
                }
              />
              <Route path={ROUTES.legacyQuotations} element={<LegacyClientQuotationRedirect />} />
              <Route path={ROUTES.legacyQuotationDetails} element={<LegacyClientQuotationRedirect />} />
              <Route
                path={ROUTES.portal}
                element={
                  <RequireAuth>
                    <ClientPortalGate><PortalHomePage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalHome}
                element={
                  <RequireAuth>
                    <ClientPortalGate><PortalHomePage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalCompanyProfile}
                element={
                  <RequireAuth>
                    <ClientPortalGate><PortalCompanyProfilePage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalApplications}
                element={
                  <RequireAuth>
                    <ClientPortalGate><CabApplicationRegisterPage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalOffers}
                element={
                  <RequireAuth>
                    <ClientPortalGate><CabOfferRegisterPage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalInvoices}
                element={
                  <RequireAuth>
                    <ClientPortalGate><Navigate to={ROUTES.cabInvoices} replace /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalAgreements}
                element={
                  <RequireAuth>
                    <ClientPortalGate><CabCertificationAgreementsPage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalAudits}
                element={
                  <RequireAuth>
                    <ClientPortalGate><CabAuditSchedulePage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalFindings}
                element={
                  <RequireAuth>
                    <ClientPortalGate><CabNonconformitiesPage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
              <Route
                path={ROUTES.portalCertificates}
                element={
                  <RequireAuth>
                    <ClientPortalGate><CabCertificateRegisterPage /></ClientPortalGate>
                  </RequireAuth>
                }
              />
            <Route path="*" element={<NotFoundRoute />} />
          </Routes>
          </Suspense>
          </RouteSkeletonOverlay>
          </CabSidebarProvider>
        </BrowserRouter>
      </DirectionProvider>
  );
}