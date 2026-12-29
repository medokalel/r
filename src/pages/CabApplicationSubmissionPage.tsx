import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { useCabApplicationSubmissionState } from '@/components/dashboard/cab/useCabApplicationSubmissionState'
import { DashboardFooter } from '@/components/dashboard/DashboardFooter'
import { EntityDataForm } from '@/components/dashboard/EntityDataForm'
import {
  EntityDataNav,
  subSections,
  type EntityDataSubSection,
  type EntityDataViewTab,
} from '@/components/dashboard/EntityDataNav'
import { ApplicationFormContext } from '@/components/dashboard/entityData/ApplicationFormContext'
import { ApplicationLoadingSkeleton } from '@/components/dashboard/entityData/ApplicationLoadingSkeleton'
import { listMissingAnswers, showMissingAnswers } from '@/components/dashboard/entityData/applicationFieldErrors'
import type { StandardKey } from '@/components/dashboard/entityData/fieldTypes'
import { ProcessStepper } from '@/components/dashboard/ProcessStepper'
import { cabPhaseText, useApplicationPhase } from '@/lib/applicationPhase'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { useApplicationDraftTourSteps } from '@/config/applicationDraftTourSteps'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { getCabCertificationApplication, startCabClientApplication } from '@/lib/api/cabCertificationApplicationApi'
import { deriveClientCode, listAllCabAuditClients, type CabAuditClientListItem } from '@/lib/api/clientRegistrationApi'
import {
  ROUTES,
  cabApplicationReceiptPath,
  cabApplicationReviewPath,
  cabApplicationSubmissionPath,
} from '@/lib/routes'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const STATUS_VIEWS: EntityDataViewTab[] = ['progress']

const viewTabCopyKeys: Record<
  'entityData' | 'documents',
  { title: string; subtitle: string }
> = {
  entityData: {
    title: 'accreditation.entityData.title',
    subtitle: 'accreditation.entityData.subtitle',
  },
  documents: {
    title: 'accreditation.entityData.documents.pageTitle',
    subtitle: 'accreditation.entityData.documents.pageSubtitle',
  },
}

function ClientPicker() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [clients, setClients] = useState<CabAuditClientListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [selectedClientId, setSelectedClientId] = useState('')

  useEffect(() => {
    let cancelled = false
    listAllCabAuditClients()
      .then((items) => {
        if (!cancelled) setClients(items)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setClients([])
        toast.error(getUserErrorMessage(err, t, { fallbackKey: 'cab.clientsPage.loadError' }))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [t])

  const options = useMemo(
    () =>
      clients.map((client) => {
        const location = client.city || client.address
        return {
          value: client.id,
          label: `${deriveClientCode(client.id)} — ${client.name}${location ? ` (${location})` : ''}`,
        }
      }),
    [clients],
  )

  const start = async () => {
    if (!selectedClientId) return
    setStarting(true)
    try {
      const application = await startCabClientApplication(selectedClientId)
      const fill = searchParams.get('fill') === '1'
      navigate(
        cabApplicationSubmissionPath(selectedClientId, application.id, { fill }),
        { replace: true },
      )
    } catch (caught) {
      toast.error(getUserErrorMessage(caught, t))
    } finally {
      setStarting(false)
    }
  }

  return (
    <section className="mx-auto w-full max-w-[640px] rounded-[var(--radius-md)] border border-[#ececec] bg-white p-6">
      <h2 className="text-[20px] font-semibold text-neutral-900">
        {t('cab.applicationSubmission.selectClient')}
      </h2>
      <p className="mb-5 mt-1 text-[14px] text-neutral-500">
        {t('cab.applicationSubmission.selectClientHint')}
      </p>
      <SearchableSelect
        value={selectedClientId}
        onChange={setSelectedClientId}
        options={options}
        placeholder={
          loading
            ? t('common.loading')
            : clients.length === 0
              ? t('cab.applicationSubmission.noClients')
              : t('cab.applicationSubmission.clientPlaceholder')
        }
        searchPlaceholder={t('cab.applicationSubmission.clientSearchPlaceholder')}
        disabled={loading || starting || clients.length === 0}
      />
      <Button
        variant="primary"
        className="mt-5 w-full"
        disabled={!selectedClientId || starting}
        onClick={() => void start()}
      >
        {starting ? t('common.loading') : t('cab.applicationSubmission.startApplication')}
      </Button>
    </section>
  )
}

export function CabApplicationSubmissionPage() {
  const { t, i18n } = useTranslation()
  const isRTL = i18n.dir() === 'rtl'
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const selectedClientId = searchParams.get('clientId')
  const contentRef = useRef<HTMLDivElement>(null)
  const [activeSubSection, setActiveSubSection] = useState<EntityDataSubSection>('legalIdentity')
  const [activeViewTab, setActiveViewTab] = useState<EntityDataViewTab>('entityData')
  const [activeAction, setActiveAction] = useState<'next' | 'draft' | null>(null)

  const {
    contextValue,
    form,
    update,
    clientId,
    applicationId,
    loading,
    status,
    orderNumber,
    saving,
    submitting,
    notification,
    loadError,
    reload,
    saveDraft,
    submit,
    fillData,
  } = useCabApplicationSubmissionState()

  const isReadOnly = status !== 'DRAFT'
  const { phase } = useApplicationPhase(applicationId, status, getCabCertificationApplication)

  const selectedStandards = form.selectedStandards
  const activeIndex = subSections.indexOf(activeSubSection)
  const isStatusView = STATUS_VIEWS.includes(activeViewTab)
  const copyKeys =
    activeViewTab === 'entityData' || activeViewTab === 'documents'
      ? viewTabCopyKeys[activeViewTab]
      : { title: '', subtitle: '' }

  const scrollToContent = useCallback(() => {
    contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleSubSectionChange = useCallback(
    (section: EntityDataSubSection) => {
      setActiveSubSection(section)
      scrollToContent()
    },
    [scrollToContent],
  )

  const handleViewTabChange = useCallback(
    (tab: EntityDataViewTab) => {
      setActiveViewTab(tab)
      scrollToContent()
    },
    [scrollToContent],
  )

  const handleBack = useCallback(() => {
    if (activeViewTab === 'documents') {
      handleViewTabChange('entityData')
      return
    }
    if (activeIndex > 0) handleSubSectionChange(subSections[activeIndex - 1])
  }, [
    activeIndex,
    activeViewTab,
    handleSubSectionChange,
    handleViewTabChange,
  ])

  const handleNext = useCallback(async () => {
    // A step is only left once it is complete, and nothing incomplete is sent: say what is missing and where.
    if (!isReadOnly && (activeViewTab === 'entityData' || activeViewTab === 'documents')) {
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
      if (isReadOnly) {
        if (activeViewTab === 'documents') {
          navigate(ROUTES.cabApplicationRegister)
          return
        }
        if (activeIndex >= subSections.length - 1) {
          handleViewTabChange('documents')
        } else {
          handleSubSectionChange(subSections[activeIndex + 1])
        }
        return
      }
      if (activeViewTab === 'documents') {
        const submitted = await submit()
        if (submitted) handleViewTabChange('progress')
        return
      }
      const saved = await saveDraft()
      if (!saved) return
      if (activeIndex >= subSections.length - 1) {
        handleViewTabChange('documents')
      } else {
        handleSubSectionChange(subSections[activeIndex + 1])
      }
    } finally {
      setActiveAction(null)
    }
  }, [
    activeIndex,
    activeSubSection,
    activeViewTab,
    form,
    handleSubSectionChange,
    handleViewTabChange,
    isReadOnly,
    navigate,
    saveDraft,
    submit,
    t,
  ])

  const handleSaveDraft = useCallback(async () => {
    setActiveAction('draft')
    try {
      await saveDraft()
    } finally {
      setActiveAction(null)
    }
  }, [saveDraft])

  const setSelectedStandards = useCallback(
    (standards: StandardKey[]) => update('selectedStandards', standards),
    [update],
  )
  const busy = saving || submitting
  const nextDisabled = busy || loading || isStatusView

  // Save / submit results are shown as toasts instead of inside the footer.
  useEffect(() => {
    if (notification) toast[notification.type](notification.message)
  }, [notification])

  const workflowLinks =
    applicationId && (clientId || selectedClientId) ? (
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          to={cabApplicationReviewPath(applicationId, clientId ?? selectedClientId ?? undefined)}
          className="rounded-[var(--radius-sm)] bg-primary px-6 py-3 text-[16px] font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          {t('cab.applicationSubmission.reviewApplication')}
        </Link>
        <Link
          to={cabApplicationReceiptPath(applicationId, clientId ?? selectedClientId ?? undefined)}
          className="rounded-[var(--radius-sm)] border border-primary px-6 py-3 text-[16px] font-semibold text-primary transition-colors hover:bg-primary-subtle"
        >
          {t('cab.applicationSubmission.viewReceipt')}
        </Link>
        <Link
          to={ROUTES.cabApplicationRegister}
          className="rounded-[var(--radius-sm)] px-6 py-3 text-[16px] font-semibold text-neutral-600 hover:text-primary"
        >
          {t('cab.applicationSubmission.backToRegister')}
        </Link>
      </div>
    ) : null

  const tourSteps = useApplicationDraftTourSteps()

  return (
    <CabLayout
      sidebarVariant="applicationDraft"
      tourId="cab-application-draft"
      tourSteps={tourSteps}
    >
      <ApplicationFormContext.Provider value={contextValue}>
        <CabTourStep steps={tourSteps} stepId="header">
          <CabHeader
            title={
              isReadOnly
                ? t('cab.applicationSubmission.viewTitle')
                : t('cab.applicationSubmission.title')
            }
            notificationCount={3}
          />
        </CabTourStep>
        <CabTourStep steps={tourSteps} stepId="stepper">
          {/* The audit client's own bar and phase, so both sides see the same step. */}
          {phase && (
            <ProcessStepper stage={phase.stage} message={isReadOnly && !isStatusView ? cabPhaseText(t, phase) : undefined} />
          )}
        </CabTourStep>

        <div ref={contentRef} className="flex flex-1 flex-col gap-5 overflow-auto p-5">
          <nav className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <div className="flex items-center gap-2">
              <Link to={ROUTES.cabApplicationRegister} className="text-neutral-400 hover:text-primary">
                {t('cab.applicationRegister.title')}
              </Link>
              <span className="text-neutral-400">/</span>
              <span className="font-medium text-neutral-700">
                {isReadOnly
                  ? t('cab.applicationSubmission.viewTitle')
                  : isStatusView
                    ? t('cab.applicationSubmission.submitted')
                    : t('cab.applicationSubmission.title')}
              </span>
              {orderNumber && (
                <span className="text-neutral-400" dir="ltr">
                  · {orderNumber}
                </span>
              )}
            </div>
            {selectedClientId && !isStatusView && !isReadOnly && (
              <Button variant="outline" size="sm" disabled={busy || loading} onClick={fillData}>
                {t('cab.applicationRegister.fillData')}
              </Button>
            )}
          </nav>

          {!selectedClientId ? (
            <ClientPicker />
          ) : loadError ? (
            <div className="flex flex-1 items-center justify-center rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
              <ErrorState
                variant={loadError === 'rateLimit' ? 'rateLimit' : 'generic'}
                description={
                  loadError === 'notFound' || loadError === 'forbidden' || loadError === 'network'
                    ? t(`errors.${loadError}`)
                    : undefined
                }
                onRetry={reload}
              />
            </div>
          ) : loading ? (
            <div className="flex-1 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
              <ApplicationLoadingSkeleton />
            </div>
          ) : (
            <>
              {!isStatusView && copyKeys.title && (
                <div className="space-y-2">
                  <h1 className="text-h3-semi text-neutral-900">{t(copyKeys.title)}</h1>
                  <p className={cn('text-body-2 text-neutral-600', isRTL && 'font-light')}>
                    {t(copyKeys.subtitle)}
                  </p>
                </div>
              )}

              <div className="flex flex-1 flex-col gap-5 lg:flex-row">
                {!isStatusView && (
                  <CabTourStep steps={tourSteps} stepId="workflow-progress">
                    <EntityDataNav
                      activeSubSection={activeSubSection}
                      activeViewTab={activeViewTab}
                      onSubSectionChange={handleSubSectionChange}
                      onViewTabChange={handleViewTabChange}
                    />
                  </CabTourStep>
                )}
                <CabTourStep steps={tourSteps} stepId="form-content" className="min-w-0 flex-1">
                  <div className="min-w-0 flex-1 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
                    <fieldset
                      disabled={isReadOnly}
                      className={cn(
                        'min-w-0 border-0 p-0',
                        isReadOnly && 'pointer-events-none opacity-90',
                      )}
                    >
                      <legend className="sr-only">
                        {isReadOnly
                          ? t('cab.applicationSubmission.viewTitle')
                          : t('cab.applicationSubmission.title')}
                      </legend>
                      <EntityDataForm
                        section={activeSubSection}
                        viewTab={activeViewTab}
                        selectedStandards={selectedStandards}
                        onSelectedStandardsChange={isReadOnly ? () => undefined : setSelectedStandards}
                        phase={phase}
                        forCab
                      />
                    </fieldset>
                    {isStatusView && <div className="mt-6">{workflowLinks}</div>}
                  </div>
                </CabTourStep>
              </div>
            </>
          )}
        </div>

        {selectedClientId && !isStatusView && (
          <CabTourStep steps={tourSteps} stepId="action-buttons">
            <DashboardFooter
              backDisabled={
                busy ||
                (activeViewTab === 'entityData' && activeIndex === 0)
              }
              nextDisabled={nextDisabled}
              nextLabel={
                activeAction === 'next' && busy
                  ? t('common.loading')
                  : activeViewTab === 'documents'
                    ? isReadOnly
                      ? t('cab.applicationSubmission.backToRegister')
                      : t('accreditation.messages.submitRequest')
                    : undefined
              }
              onBack={handleBack}
              onNext={handleNext}
              onSaveDraft={isReadOnly ? undefined : handleSaveDraft}
              saveDraftDisabled={busy || loading}
              saveDraftLoading={saving && activeAction === 'draft'}
            />
          </CabTourStep>
        )}
      </ApplicationFormContext.Provider>
    </CabLayout>
  )
}
