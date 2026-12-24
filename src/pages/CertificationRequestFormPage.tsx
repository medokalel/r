import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AccreditationHeader } from '@/components/dashboard/AccreditationHeader'
import { DashboardFooter } from '@/components/dashboard/DashboardFooter'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { EntityDataForm } from '@/components/dashboard/EntityDataForm'
import {
  EntityDataNav,
  subSections,
  type EntityDataSubSection,
  type EntityDataViewTab,
} from '@/components/dashboard/EntityDataNav'
import { listApplications } from '@/lib/api/certificationApplicationApi'
import { ApplicationFormContext } from '@/components/dashboard/entityData/ApplicationFormContext'
import { ApplicationLoadingSkeleton } from '@/components/dashboard/entityData/ApplicationLoadingSkeleton'
import { FieldSelectionSummary } from '@/components/dashboard/entityData/FieldSelectionSummary'
import type { FieldPhase, SectorKey, StandardKey } from '@/components/dashboard/entityData/fieldTypes'
import { isSectionComplete } from '@/components/dashboard/entityData/applicationValidation'
import { useApplicationState } from '@/components/dashboard/entityData/useApplicationState'
import { ProcessStepper } from '@/components/dashboard/ProcessStepper'
import { REQUEST_STAGE_KEYS, requestStageIndex, requestStageRecordsFor, type RequestStageRecords } from '@/lib/clientStages'
import { listClientAudits } from '@/lib/api/clientAuditsApi'
import { listClientCertificates } from '@/lib/api/clientCertificatesApi'
import {
  getClientQuotationState,
  listClientQuotations,
  type ClientQuotationRecord,
} from '@/lib/api/clientQuotationsApi'
import { resolveRequestStatus } from '@/lib/clientRequestStatus'
import { AppLayout } from '@/components/layout/AppLayout'
import { AppIcon, DownloadTrayIcon } from '@/components/icons'
import { ErrorState } from '@/components/ui'
import { exportClientApplicationPdf } from '@/lib/export/exportClientApplicationPdf'
import { toast } from '@/lib/toast'
import { useCertificationRequestFormTourSteps } from '@/config/auditeeTourSteps'
import { TourProvider } from '@/context/TourContext'
import { ROUTES } from '@/lib/routes'

const STATUS_VIEWS: EntityDataViewTab[] = ['approved', 'underReview', 'rejected', 'quotation']

const viewTabCopyKeys: Record<EntityDataViewTab, { title: string; subtitle: string }> = {
  entityData: {
    title: 'accreditation.entityData.title',
    subtitle: 'accreditation.entityData.subtitle',
  },
  field: {
    title: 'accreditation.entityData.field.pageTitle',
    subtitle: 'accreditation.entityData.field.pageSubtitle',
  },
  documents: {
    title: 'accreditation.entityData.documents.pageTitle',
    subtitle: 'accreditation.entityData.documents.pageSubtitle',
  },
  feedback: {
    title: 'accreditation.entityData.feedback.pageTitle',
    subtitle: 'accreditation.entityData.feedback.pageSubtitle',
  },
  approved: { title: '', subtitle: '' },
  underReview: { title: '', subtitle: '' },
  rejected: { title: '', subtitle: '' },
  quotation: { title: '', subtitle: '' },
}

export function CertificationRequestFormPage() {
  const { t, i18n } = useTranslation()
  const isRTL = i18n.dir() === 'rtl'
  const navigate = useNavigate()
  const tourSteps = useCertificationRequestFormTourSteps()
  const [activeSubSection, setActiveSubSection] = useState<EntityDataSubSection>('legalIdentity')
  const [activeViewTab, setActiveViewTab] = useState<EntityDataViewTab>('entityData')
  const [fieldPhase, setFieldPhase] = useState<FieldPhase>('sectors')
  // Which footer button triggered the in-flight save, so only that button
  // shows the loading state (Next and Save draft both call saveDraft)
  const [activeAction, setActiveAction] = useState<'next' | 'draft' | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const { contextValue, loading, saving, submitting, status, orderNumber, notification, loadError, reload, saveDraft, submit } =
    useApplicationState()
  const { form, update, applicationId } = contextValue
  const standardsKey = form.selectedStandards.join(',')
  // Every stage past the offer comes from the order's records, not from the request's
  // status: the audit plan carries planning, execution and reporting, the certificate
  // records carry the decision, and the client's own offers carry the quotation.
  const [stageRecords, setStageRecords] = useState<RequestStageRecords>({})
  // The offers of this client, kept so the bar can read the same client-facing status
  // the request cards read instead of the raw backend status.
  const [clientQuotations, setClientQuotations] = useState<ClientQuotationRecord[]>([])
  // The bar waits for the records: drawing it from the status first would show the
  // offer stage and then jump forward once they arrive.
  const [stageRecordsReady, setStageRecordsReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    // These are the portal's own lists, scoped to the signed-in client.
    Promise.all([
      listClientAudits().catch(() => null),
      listClientCertificates().catch(() => null),
      listClientQuotations().catch(() => null),
    ])
      .then(([auditPlans, certificates, quotations]) => {
        if (cancelled) return
        // A failed read only loses the stages that read feeds: the bar keeps whatever
        // the request's own status and the other records already support.
        setClientQuotations(quotations ?? [])
        setStageRecords(
          requestStageRecordsFor({
            applicationId,
            orderNumber,
            standards: form.selectedStandards,
            status,
            auditPlans: (auditPlans ?? []).map((plan) => ({
              applicationNumber: plan.applicationNumber,
              agreementActive: Boolean(plan.execution?.preparation?.agreementActive),
              executionStarted: Boolean(plan.execution?.started),
              stageReport: Boolean(plan.stageReport),
            })),
            certificates: certificates ?? [],
            quotations: (quotations ?? []).map((record) => ({
              applicationId: record.applicationId,
              accepted: getClientQuotationState(record) === 'accepted',
              // The receipt lives on the quotation the CAB issued, which the client
              // record wraps; that nested status is what the offer page shows.
              receiptStatus: record.quotation?.receiptStatus ?? null,
              paymentReceipt: record.quotation?.paymentReceipt
                ? { status: record.quotation.paymentReceipt.status ?? null }
                : null,
            })),
          }),
        )
      })
      .finally(() => {
        if (!cancelled) setStageRecordsReady(true)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId, orderNumber, standardsKey, status])

  // The same client-facing status the request cards read, so the bar cannot lag behind
  // a card that already shows the offer accepted while the backend still says approved.
  const clientStatus = useMemo(
    () => resolveRequestStatus({ id: applicationId ?? '', status }, clientQuotations).status,
    [applicationId, status, clientQuotations],
  )

  // The bar's stage, used for the copy under it, so the two can never disagree.
  const activeStageKey = REQUEST_STAGE_KEYS[requestStageIndex(clientStatus, stageRecords)]

  const [searchParams] = useSearchParams()
  const requestedView = searchParams.get('view')
  const [lastReviewOrderNumber, setLastReviewOrderNumber] = useState<string | null>(null)

  // On a brand-new request (no ?id=) there is no order number yet, so the
  // header falls back to the most recent under-review order's number. When
  // editing a specific application, only that application's own order number
  // may show — the fallback must never leak in from a prior "new request" view.
  useEffect(() => {
    if (searchParams.get('id')) {
      setLastReviewOrderNumber(null)
      return
    }
    let cancelled = false
    listApplications()
      .then((apps) => {
        if (cancelled) return
        const latest = apps.find(
          (app) =>
            (app.status === 'UNDER_REVIEW' || app.status === 'SUBMITTED') && app.orderNumber
        )
        setLastReviewOrderNumber(latest?.orderNumber ?? null)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [searchParams])
  // Keeps the skeleton up until the landing tab is decided, so the form
  // chrome never flashes before switching to a status/feedback view
  const [viewReady, setViewReady] = useState(!searchParams.get('id'))

  // Land on the tab the listing asked for: "feedback" (follow up) opens the
  // feedback tab for submitted applications; a draft under construction opens
  // on the first form tab instead so the user can continue filling it
  useEffect(() => {
    if (loading) return
    if (requestedView === 'feedback' && status !== 'DRAFT') {
      setActiveViewTab('feedback')
    } else if (status === 'SUBMITTED' || status === 'UNDER_REVIEW') {
      setActiveViewTab('underReview')
    } else if (status === 'APPROVED') {
      setActiveViewTab('approved')
    } else if (status === 'REJECTED') {
      setActiveViewTab('rejected')
    } else if (status.startsWith('QUOTATION_')) {
      // Finding 6: a quoted application lands on its status screen, not the read-only form.
      setActiveViewTab('quotation')
    }
    setViewReady(true)
  }, [loading, requestedView, status])

  const selectedSectors = form.selectedSectors
  const selectedStandards = form.selectedStandards
  const setSelectedSectors = useCallback(
    (standard: StandardKey, sectors: SectorKey[]) =>
      update('selectedSectors', { ...form.selectedSectors, [standard]: sectors }),
    [form.selectedSectors, update]
  )
  const setSelectedStandards = useCallback(
    (standards: StandardKey[]) => update('selectedStandards', standards),
    [update]
  )
  const setSelectedCodes = useCallback(
    (codes: Record<string, string[]>) => update('selectedCodes', codes),
    [update]
  )

  const activeIndex = subSections.indexOf(activeSubSection)
  const copyKeys =
    activeViewTab === 'field' && fieldPhase === 'codes'
      ? {
          title: 'accreditation.entityData.field.codesTitle',
          subtitle: 'accreditation.entityData.field.pageSubtitle',
        }
      : viewTabCopyKeys[activeViewTab]

  const scrollToContent = useCallback(() => {
    contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleSubSectionChange = useCallback(
    (section: EntityDataSubSection) => {
      setActiveSubSection(section)
      scrollToContent()
    },
    [scrollToContent]
  )

  const handleViewTabChange = useCallback(
    (tab: EntityDataViewTab) => {
      setActiveViewTab(tab)
      if (tab !== 'field') {
        setFieldPhase('sectors')
      }
      scrollToContent()
    },
    [scrollToContent]
  )

  const handleBack = useCallback(() => {
    if (activeViewTab === 'field' && fieldPhase === 'codes') {
      setFieldPhase('sectors')
      scrollToContent()
      return
    }

    if (activeViewTab === 'feedback') {
      handleViewTabChange('documents')
      return
    }

    if (activeViewTab === 'documents') {
      handleViewTabChange('field')
      return
    }

    if (activeViewTab === 'field') {
      handleViewTabChange('entityData')
      return
    }

    if (activeIndex <= 0) return
    handleSubSectionChange(subSections[activeIndex - 1])
  }, [activeIndex, activeViewTab, fieldPhase, handleSubSectionChange, handleViewTabChange, scrollToContent])

  const handleNext = useCallback(async () => {
    setActiveAction('next')
    try {
      // The last form step submits the whole application instead of advancing
      if (activeViewTab === 'documents') {
        const submitted = await submit()
        if (submitted) handleViewTabChange('underReview')
        return
      }

      // Feedback is a terminal view — Next returns to the requests list
      if (activeViewTab === 'feedback') {
        navigate(ROUTES.certificationRequests)
        return
      }

      // Every other step persists the draft before moving on
      const saved = await saveDraft()
      if (!saved) return

      if (activeViewTab === 'field' && fieldPhase === 'sectors') {
        setFieldPhase('codes')
        scrollToContent()
        return
      }

      if (activeViewTab === 'field' && fieldPhase === 'codes') {
        handleViewTabChange('documents')
        return
      }

      if (activeViewTab === 'entityData') {
        if (activeIndex >= subSections.length - 1) {
          handleViewTabChange('field')
          return
        }
        handleSubSectionChange(subSections[activeIndex + 1])
      }
    } finally {
      setActiveAction(null)
    }
  }, [
    activeIndex,
    activeViewTab,
    fieldPhase,
    handleSubSectionChange,
    handleViewTabChange,
    navigate,
    saveDraft,
    scrollToContent,
    submit,
  ])

  const handleSaveDraftClick = useCallback(async () => {
    setActiveAction('draft')
    try {
      await saveDraft()
    } finally {
      setActiveAction(null)
    }
  }, [saveDraft])

  const isFieldSectorsView = activeViewTab === 'field' && fieldPhase === 'sectors'
  const isStatusView = STATUS_VIEWS.includes(activeViewTab)
  const busy = saving || submitting

  // Submit validation requires every chosen standard to have at least one
  // sector and at least one IAF code of its own
  const standardsMissingSectors = selectedStandards.filter(
    (standard) => (selectedSectors[standard] ?? []).length === 0
  )
  const standardsMissingCodes = selectedStandards.filter(
    (standard) =>
      !Object.entries(form.selectedCodes).some(
        ([key, codes]) => key.startsWith(`${standard}:`) && codes.length > 0
      )
  )
  const anySectorSelected = Object.values(selectedSectors).some(
    (sectors) => sectors.length > 0
  )

  const footerBackDisabled =
    busy ||
    isStatusView ||
    (activeViewTab === 'entityData' && activeIndex === 0) ||
    (activeViewTab === 'field' && fieldPhase === 'sectors')

  const footerSaveDraftDisabled = busy || loading || isStatusView

  const footerNextDisabled =
    busy ||
    loading ||
    isStatusView ||
    (activeViewTab === 'entityData' && !isSectionComplete(activeSubSection, form)) ||
    (activeViewTab === 'field' &&
      fieldPhase === 'sectors' &&
      (!anySectorSelected || standardsMissingSectors.length > 0)) ||
    (activeViewTab === 'field' && fieldPhase === 'codes' && standardsMissingCodes.length > 0) ||
    (activeViewTab === 'documents' && !form.agreed)

  const footerNextLabel =
    busy && activeAction === 'next'
      ? t('common.loading')
      : activeViewTab === 'documents'
        ? t('accreditation.messages.submitRequest')
        : undefined

  const standardLabel = (standard: StandardKey) =>
    t(`accreditation.entityData.field.standards.${standard}`)
  const listSeparator = isRTL ? '، ' : ', '
  const missingHint =
    activeViewTab === 'field' && fieldPhase === 'sectors' && standardsMissingSectors.length > 0
      ? t('accreditation.entityData.field.missingSectorsHint', {
          standards: standardsMissingSectors.map(standardLabel).join(listSeparator),
        })
      : activeViewTab === 'field' && fieldPhase === 'codes' && standardsMissingCodes.length > 0
        ? t('accreditation.entityData.field.missingCodesHint', {
            standards: standardsMissingCodes.map(standardLabel).join(listSeparator),
          })
        : null

  // Save / submit results are shown as toasts instead of inside the footer.
  useEffect(() => {
    if (notification) toast[notification.type](notification.message)
  }, [notification])

  const footerStartContent = missingHint ? (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      {isFieldSectorsView && (
        <FieldSelectionSummary
          selectedSectors={[...new Set(Object.values(selectedSectors).flat())]}
        />
      )}
      <p className="min-w-0 rounded-[var(--radius-sm)] bg-[#fef3c6] px-3 py-1.5 text-[14px] font-medium text-[#a58401]">
        {missingHint}
      </p>
    </div>
  ) : isFieldSectorsView ? (
    <FieldSelectionSummary
      selectedSectors={[...new Set(Object.values(selectedSectors).flat())]}
    />
  ) : undefined

  return (
    <TourProvider tourId="certification-request-form" steps={tourSteps}>
      <AppLayout>
        <ApplicationFormContext.Provider value={contextValue}>
          <DashboardTourStep steps={tourSteps} stepId="form-header">
            <AccreditationHeader orderNumber={orderNumber ?? lastReviewOrderNumber ?? undefined} />
          </DashboardTourStep>
          {stageRecordsReady && (
            <ProcessStepper variant="client" activeStep={requestStageIndex(clientStatus, stageRecords)} />
          )}

          <div ref={contentRef} className="flex flex-1 flex-col gap-5 overflow-auto p-5">
            {loadError ? (
              <div className="flex flex-1 items-center justify-center rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
                <ErrorState
                  variant={loadError === 'rateLimit' ? 'rateLimit' : 'generic'}
                  title={loadError === 'rateLimit' ? t('errors.rateLimit.title') : undefined}
                  description={
                    loadError === 'rateLimit'
                      ? t('errors.rateLimit.description')
                      : loadError === 'notFound' || loadError === 'forbidden' || loadError === 'network'
                        ? t(`errors.${loadError}`)
                        : undefined
                  }
                  onRetry={reload}
                />
              </div>
            ) : loading || !viewReady ? (
              <div className="flex-1 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
                <ApplicationLoadingSkeleton />
              </div>
            ) : (
              <>
                {isStatusView && searchParams.get('id') && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const id = searchParams.get('id')
                        if (!id) return
                        exportClientApplicationPdf(id, t, i18n.language).catch(() =>
                          toast.error(t('errors.generic')),
                        )
                      }}
                      className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-[#1236a3] bg-white px-4 text-[13px] font-semibold text-primary transition-colors hover:bg-[#f3f6fd]"
                    >
                      <AppIcon icon={DownloadTrayIcon} size={18} />
                      <span>
                        {i18n.language?.startsWith('ar')
                          ? 'تحميل نسخة الطلب PDF'
                          : 'Download Application PDF'}
                      </span>
                    </button>
                  </div>
                )}

                {!isStatusView && copyKeys.title && (
                  <div className="space-y-2">
                    <h2 className="text-h3-semi text-neutral-900">{t(copyKeys.title)}</h2>
                    <p className={`text-body-2 text-neutral-600${isRTL ? ' font-light' : ''}`}>{t(copyKeys.subtitle)}</p>
                  </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col gap-4 lg:flex-row lg:gap-5">
                  {!isStatusView && (
                    <EntityDataNav
                      activeSubSection={activeSubSection}
                      activeViewTab={activeViewTab}
                      onSubSectionChange={handleSubSectionChange}
                      onViewTabChange={handleViewTabChange}
                    />
                  )}
                  <div className="min-w-0 flex-1 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
                    <EntityDataForm
                      section={activeSubSection}
                      viewTab={activeViewTab}
                      fieldPhase={fieldPhase}
                      selectedSectors={selectedSectors}
                      onSelectedSectorsChange={setSelectedSectors}
                      selectedStandards={selectedStandards}
                      onSelectedStandardsChange={setSelectedStandards}
                      selectedCodes={form.selectedCodes}
                      onSelectedCodesChange={setSelectedCodes}
                      activeStageKey={activeStageKey}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <DashboardFooter
            backDisabled={footerBackDisabled}
            nextDisabled={footerNextDisabled}
            nextLabel={footerNextLabel}
            startContent={footerStartContent}
            onBack={handleBack}
            onNext={handleNext}
            onSaveDraft={handleSaveDraftClick}
            saveDraftDisabled={footerSaveDraftDisabled}
            saveDraftLoading={saving && activeAction === 'draft'}
          />
        </ApplicationFormContext.Provider>
      </AppLayout>
    </TourProvider>
  )
}