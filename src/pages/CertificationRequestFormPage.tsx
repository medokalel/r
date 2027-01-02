import { useCallback, useEffect, useRef, useState } from 'react'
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
import { getApplication, listApplications } from '@/lib/api/certificationApplicationApi'
import { ApplicationFormContext } from '@/components/dashboard/entityData/ApplicationFormContext'
import { ApplicationLoadingSkeleton } from '@/components/dashboard/entityData/ApplicationLoadingSkeleton'
import type { StandardKey } from '@/components/dashboard/entityData/fieldTypes'
import { listMissingAnswers, showMissingAnswers } from '@/components/dashboard/entityData/applicationFieldErrors'
import { useApplicationState } from '@/components/dashboard/entityData/useApplicationState'
import { ProcessStepper } from '@/components/dashboard/ProcessStepper'
import { clientPhaseText, useApplicationPhase } from '@/lib/applicationPhase'
import { AppLayout } from '@/components/layout/AppLayout'
import { AppIcon, DownloadTrayIcon } from '@/components/icons'
import { ErrorState } from '@/components/ui'
import { exportClientApplicationPdf } from '@/lib/export/exportClientApplicationPdf'
import { toast } from '@/lib/toast'
import { useCertificationRequestFormTourSteps } from '@/config/auditeeTourSteps'
import { TourProvider } from '@/context/TourContext'
import { ROUTES } from '@/lib/routes'

const STATUS_VIEWS: EntityDataViewTab[] = ['progress', 'rejected']

const viewTabCopyKeys: Record<EntityDataViewTab, { title: string; subtitle: string }> = {
  entityData: {
    title: 'accreditation.entityData.title',
    subtitle: 'accreditation.entityData.subtitle',
  },
  documents: {
    title: 'accreditation.entityData.documents.pageTitle',
    subtitle: 'accreditation.entityData.documents.pageSubtitle',
  },
  feedback: {
    title: 'accreditation.entityData.feedback.pageTitle',
    subtitle: 'accreditation.entityData.feedback.pageSubtitle',
  },
  progress: { title: '', subtitle: '' },
  rejected: { title: '', subtitle: '' },
}

export function CertificationRequestFormPage() {
  const { t, i18n } = useTranslation()
  const isRTL = i18n.dir() === 'rtl'
  const navigate = useNavigate()
  const tourSteps = useCertificationRequestFormTourSteps()
  const [activeSubSection, setActiveSubSection] = useState<EntityDataSubSection>('legalIdentity')
  const [activeViewTab, setActiveViewTab] = useState<EntityDataViewTab>('entityData')
  // Which footer button triggered the in-flight save, so only that button
  // shows the loading state (Next and Save draft both call saveDraft)
  const [activeAction, setActiveAction] = useState<'next' | 'draft' | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const { contextValue, loading, saving, submitting, status, orderNumber, notification, loadError, reload, saveDraft, submit } =
    useApplicationState()
  const { form, update, applicationId } = contextValue
  const { phase, status: latestStatus } = useApplicationPhase(applicationId, status, getApplication)

  // A decision made while the status screen is open, such as a rejection, opens its own screen.
  // Never from the other tabs: a message being written there would be lost.
  useEffect(() => {
    if (activeViewTab === 'progress' && latestStatus !== status) reload()
  }, [activeViewTab, latestStatus, reload, status])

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
    } else if (status === 'REJECTED') {
      setActiveViewTab('rejected')
    } else if (status !== 'DRAFT') {
      // Finding 6: a sent application lands on its status screen, not the read-only form.
      setActiveViewTab('progress')
    }
    setViewReady(true)
  }, [loading, requestedView, status])

  const selectedStandards = form.selectedStandards
  const setSelectedStandards = useCallback(
    (standards: StandardKey[]) => update('selectedStandards', standards),
    [update]
  )
  const activeIndex = subSections.indexOf(activeSubSection)
  const copyKeys = viewTabCopyKeys[activeViewTab]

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
      scrollToContent()
    },
    [scrollToContent]
  )

  const handleBack = useCallback(() => {
    if (activeViewTab === 'feedback') {
      handleViewTabChange('documents')
      return
    }

    if (activeViewTab === 'documents') {
      handleViewTabChange('entityData')
      return
    }

    if (activeIndex <= 0) return
    handleSubSectionChange(subSections[activeIndex - 1])
  }, [activeIndex, activeViewTab, handleSubSectionChange, handleViewTabChange])

  const handleNext = useCallback(async () => {
    // A step is only left once it is complete, and nothing incomplete is sent: say what is missing and where.
    if (!contextValue.readOnly && (activeViewTab === 'entityData' || activeViewTab === 'documents')) {
      const missing = listMissingAnswers(form, t, activeViewTab === 'documents' ? undefined : [activeSubSection])
      if (missing.length > 0) {
        showMissingAnswers(missing, t, (section) => {
          if (activeViewTab !== 'entityData') handleViewTabChange('entityData')
          if (section !== activeSubSection) handleSubSectionChange(section)
        })
        return
      }
    }
    setActiveAction('next')
    try {
      // The last form step submits the whole application instead of advancing
      if (activeViewTab === 'documents') {
        const submitted = await submit()
        if (submitted) handleViewTabChange('progress')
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

      if (activeViewTab === 'entityData') {
        if (activeIndex >= subSections.length - 1) {
          handleViewTabChange('documents')
          return
        }
        handleSubSectionChange(subSections[activeIndex + 1])
      }
    } finally {
      setActiveAction(null)
    }
  }, [
    activeIndex,
    activeSubSection,
    activeViewTab,
    contextValue.readOnly,
    form,
    handleSubSectionChange,
    handleViewTabChange,
    navigate,
    saveDraft,
    submit,
    t,
  ])

  const handleSaveDraftClick = useCallback(async () => {
    setActiveAction('draft')
    try {
      await saveDraft()
    } finally {
      setActiveAction(null)
    }
  }, [saveDraft])

  const isStatusView = STATUS_VIEWS.includes(activeViewTab)
  const busy = saving || submitting

  const footerBackDisabled =
    busy ||
    isStatusView ||
    (activeViewTab === 'entityData' && activeIndex === 0)

  const footerSaveDraftDisabled = busy || loading || isStatusView || contextValue.readOnly

  const footerNextDisabled = busy || loading || isStatusView || (contextValue.readOnly && activeViewTab === 'documents')

  const footerNextLabel =
    busy && activeAction === 'next'
      ? t('common.loading')
      : activeViewTab === 'documents'
        ? t('accreditation.messages.submitRequest')
        : undefined

  // Save / submit results are shown as toasts instead of inside the footer.
  useEffect(() => {
    if (notification) toast[notification.type](notification.message)
  }, [notification])

  return (
    <TourProvider tourId="certification-request-form" steps={tourSteps}>
      <AppLayout>
        <ApplicationFormContext.Provider value={contextValue}>
          <DashboardTourStep steps={tourSteps} stepId="form-header">
            <AccreditationHeader orderNumber={orderNumber ?? lastReviewOrderNumber ?? undefined} />
          </DashboardTourStep>
          {phase && (
            <ProcessStepper
              stage={phase.stage}
              message={status !== 'DRAFT' && !isStatusView ? clientPhaseText(t, phase).title : undefined}
            />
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
                        exportClientApplicationPdf(id).catch(() =>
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
                      selectedStandards={selectedStandards}
                      onSelectedStandardsChange={setSelectedStandards}
                      phase={phase}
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