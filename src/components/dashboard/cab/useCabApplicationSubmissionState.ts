import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useIpLocation } from '@/hooks/useIpLocation'
import { getCountryOptions, type CountryCode } from '@/lib/countries'
import { ApiError } from '@/lib/api/client'
import { clearAuthSession, getAuthSession } from '@/lib/authStorage'
import { getCabProfile } from '@/lib/api/cabApi'
import {
  getUserErrorMessage,
  isNetworkError,
  logTechnicalError,
} from '@/lib/errorMessages'
import {
  createCabClientCertificationApplication,
  getCabClientCertificationApplication,
  submitCabClientCertificationApplication,
  updateCabClientCertificationApplicationDraft,
} from '@/lib/api/cabCertificationApplicationApi'
import {
  createCabClientBranch,
  getCabClientProfile,
  saveCabClientCompanyProfile,
} from '@/lib/api/clientRegistrationApi'
import {
  deleteApplicationDocument,
  uploadApplicationDocument,
  type ApplicationStatus,
} from '@/lib/api/certificationApplicationApi'
import type { OrganizationProfileData, OrgBranch } from '@/lib/api/organizationProfileApi'
import {
  formatCertificationSubmitError,
} from '@/components/dashboard/entityData/applicationFieldErrors'
import {
  formValuesFromApplication,
  payloadFromForm,
  prefillFromOrganization,
  profilePayloadFromForm,
  saveApplicationLocalExtras,
} from '@/components/dashboard/entityData/applicationMappers'
import type { ApplicationFormContextValue } from '@/components/dashboard/entityData/ApplicationFormContext'
import { acceptedFormatsLabel } from '@/lib/fileUpload'
import { commercialRegisterUrl, documentGroupForSlot, stampedOriginalName, withUploadedDocument } from '@/lib/documentSlots'
import {
  createEmptyBranch,
  DOCUMENT_SLOT_TYPES,
  DOCUMENT_UPLOAD_LIMITS,
  documentUploadRejection,
  EMPTY_APPLICATION_FORM,
  MAX_DOCUMENT_SIZE_MB,
  type ApplicationFormValues,
  type ApplicationNotification,
  type BranchFormValues,
  type DocumentUploadRejection,
} from '@/components/dashboard/entityData/applicationTypes'
import { useUploadState } from '@/hooks/useUploadState'

const NOTIFICATION_TIMEOUT_MS = 5000

export function useCabApplicationSubmissionState() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const clientId = searchParams.get('clientId')
  const applicationParam = searchParams.get('id')
  const [form, setForm] = useState<ApplicationFormValues>(EMPTY_APPLICATION_FORM)
  const [applicationId, setApplicationId] = useState<string | null>(applicationParam)
  const [status, setStatus] = useState<ApplicationStatus>('DRAFT')
  const [orderNumber, setOrderNumber] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(searchParams.get('clientId') && searchParams.get('id')))
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const uploadState = useUploadState<string>()
  const { setError: setUploadError, dismissError: dismissUploadError, run: runUpload } = uploadState
  const [notification, setNotification] = useState<ApplicationNotification | null>(null)
  const [loadError, setLoadError] = useState<
    'rateLimit' | 'generic' | 'notFound' | 'forbidden' | 'network' | null
  >(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [orgBranches, setOrgBranches] = useState<OrgBranch[]>([])
  const orgProfileRef = useRef<OrganizationProfileData | null>(null)
  const nextBranchIdRef = useRef(2)
  const pendingOrgBranchSavesRef = useRef<Map<number, Promise<void>>>(new Map())
  const ipLocation = useIpLocation()
  const ipDefaultsBlockedRef = useRef(false)
  const mobileCodeTouchedRef = useRef(false)
  const createdIdRef = useRef<string | null>(null)

  const update = useCallback(
    <K extends keyof ApplicationFormValues>(key: K, value: ApplicationFormValues[K]) => {
      if (key === 'mobileCountryCode') mobileCodeTouchedRef.current = true
      setForm((previous) => {
        const next = { ...previous, [key]: value }
        // a form that is not saved yet leaves nothing in the browser, so the next new one starts empty
        if (applicationId) saveApplicationLocalExtras(applicationId, next, { includeDraftSnapshot: true })
        return next
      })
    },
    [applicationId],
  )

  const notify = useCallback((value: ApplicationNotification) => setNotification(value), [])

  useEffect(() => {
    if (!notification) return
    const timer = setTimeout(() => setNotification(null), NOTIFICATION_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [notification])

  const handleApiError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        clearAuthSession()
        navigate('/login', { replace: true })
        return
      }
      setNotification({ type: 'error', message: formatCertificationSubmitError(error, t) })
    },
    [navigate, t],
  )

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  const persistIds = useCallback(
    (nextClientId: string, nextApplicationId: string) => {
      createdIdRef.current = nextApplicationId
      setApplicationId(nextApplicationId)
      setSearchParams({ clientId: nextClientId, id: nextApplicationId }, { replace: true })
    },
    [setSearchParams],
  )

  useEffect(() => {
    if (!clientId) {
      setLoading(false)
      return
    }
    // the first save only put the new draft's id in the address: what is on the page stays
    if (applicationParam && applicationParam === createdIdRef.current) return
    createdIdRef.current = null

    let cancelled = false
    setLoading(true)
    setLoadError(null)

    void (async () => {
      try {
        const profile = await getCabClientProfile(clientId)
        if (cancelled) return
        orgProfileRef.current = profile
        setOrgBranches(profile.branches ?? [])

        if (applicationParam) {
          const application = await getCabClientCertificationApplication(
            clientId,
            applicationParam,
          )
          if (cancelled) return
          setApplicationId(application.id)
          setStatus(application.status)
          setOrderNumber(application.orderNumber ?? null)
          const values = formValuesFromApplication(application)
          nextBranchIdRef.current = Math.max(values.branches.length + 1, 2)
          setForm(application.status === 'DRAFT' ? prefillFromOrganization(values, profile) : values)
        } else {
          setForm((previous) => prefillFromOrganization(previous, profile))
        }
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          clearAuthSession()
          navigate('/login', { replace: true })
          return
        }
        logTechnicalError(error)
        if (error instanceof ApiError) {
          if (error.status === 429) setLoadError('rateLimit')
          else if (error.status === 404) setLoadError('notFound')
          else if (error.status === 403) setLoadError('forbidden')
          else setLoadError('generic')
        } else {
          setLoadError(isNetworkError(error) ? 'network' : 'generic')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [applicationParam, clientId, navigate, reloadKey])

  useEffect(() => {
    if (loading || ipDefaultsBlockedRef.current || !ipLocation?.countryCode) return
    const detected = ipLocation.countryCode as CountryCode
    if (!getCountryOptions('en').some((c) => c.code === detected)) return
    ipDefaultsBlockedRef.current = true
    setForm((prev) => ({
      ...prev,
      country: prev.country ?? detected,
      mobileCountryCode:
        mobileCodeTouchedRef.current || prev.mobileNumber.trim()
          ? prev.mobileCountryCode
          : detected,
    }))
  }, [ipLocation, loading])

  // Auto-populate the CAB's own legal/trading name when a CAB creates or edits a client application
  useEffect(() => {
    let cancelled = false
    const sessionCabName = getAuthSession()?.organization?.name?.trim() || ''
    getCabProfile()
      .then(({ cab }) => {
        if (cancelled) return
        const resolvedName = cab?.tradingBrandName?.trim() || cab?.legalEntityName?.trim() || sessionCabName
        if (resolvedName) {
          setForm((prev) => (prev.targetCabName.trim() ? prev : { ...prev, targetCabName: resolvedName }))
        }
      })
      .catch(() => {
        if (!cancelled && sessionCabName) {
          setForm((prev) => (prev.targetCabName.trim() ? prev : { ...prev, targetCabName: sessionCabName }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Auto-persist readiness & local extras on change so browser refresh never wipes answers
  const hydratedRef = useRef(false)
  useEffect(() => {
    if (loading || !applicationId) return
    if (!hydratedRef.current) {
      hydratedRef.current = true
      return
    }
    saveApplicationLocalExtras(applicationId, form, {
      includeDraftSnapshot: status === 'DRAFT',
    })
  }, [applicationId, form, loading, status])

  const updateBranch = useCallback((localId: number, patch: Partial<BranchFormValues>) => {
    setForm((previous) => ({
      ...previous,
      branches: previous.branches.map((branch) =>
        branch.localId === localId ? { ...branch, ...patch } : branch,
      ),
    }))
  }, [])

  const addBranch = useCallback((): number => {
    const localId = nextBranchIdRef.current++
    setForm((previous) => ({
      ...previous,
      branches: [...previous.branches, createEmptyBranch(localId)],
    }))
    return localId
  }, [])

  const removeBranch = useCallback((localId: number) => {
    setForm((previous) => ({
      ...previous,
      branches: previous.branches.filter((branch) => branch.localId !== localId),
    }))
  }, [])

  const saveOrgBranch = useCallback(
    (localId: number, branchName: string, address: string) => {
      const name = branchName.trim()
      if (!name || !clientId || pendingOrgBranchSavesRef.current.has(localId)) return

      const promise = (async () => {
        try {
          const created = await createCabClientBranch(clientId, {
            branchName: name,
            address: address || undefined,
            branchType: 'PERMANENT',
            employeeCount: 0,
          })
          setOrgBranches((previous) => [...previous, created])
          updateBranch(localId, { sourceBranchId: created.id })
        } catch (error) {
          handleApiError(error)
        } finally {
          pendingOrgBranchSavesRef.current.delete(localId)
        }
      })()

      pendingOrgBranchSavesRef.current.set(localId, promise)
    },
    [clientId, handleApiError, updateBranch],
  )

  const waitForPendingBranchSaves = useCallback(async () => {
    await Promise.all(pendingOrgBranchSavesRef.current.values())
  }, [])

  const setSpecAnswer = useCallback((questionKey: string, value: string) => {
    setForm((previous) => ({
      ...previous,
      specAnswers: { ...previous.specAnswers, [questionKey]: value },
    }))
  }, [])

  const uploadRejectionMessage = useCallback(
    (reason: DocumentUploadRejection, file: File) =>
      reason === 'tooLarge'
        ? t('upload.errors.tooLarge', {
            name: file.name,
            maxSizeMb: MAX_DOCUMENT_SIZE_MB,
          })
        : t('upload.errors.unsupportedType', {
            name: file.name,
            formats: acceptedFormatsLabel(DOCUMENT_UPLOAD_LIMITS),
          }),
    [t],
  )

  // The CAB-side submission screen uploads the same documents as the client
  // draft, so it keeps the same per-slot state and the same pre-upload check.
  const uploadDocument = useCallback(
    async (slotId: string, file: File) => {
      const rejection = documentUploadRejection(file)
      if (rejection) {
        setUploadError(slotId, uploadRejectionMessage(rejection, file))
        return
      }
      dismissUploadError(slotId)
      await runUpload(slotId, async () => {
        try {
          const result = await uploadApplicationDocument(file)
          const entry = {
            localId: crypto.randomUUID(),
            slotId,
            documentType: DOCUMENT_SLOT_TYPES[slotId] ?? 'OTHER',
            fileUrl: result.fileUrl,
            filePath: result.filePath,
            fileName: result.fileName,
            originalName: stampedOriginalName(slotId, file.name),
            mimeType: result.mimeType,
            fileSize: result.sizeBytes,
            uploadedAt: new Date().toISOString(),
          }
          setForm((previous) => ({
            ...previous,
            documents: withUploadedDocument(previous.documents, entry),
            commercialRegisterFile:
              documentGroupForSlot(slotId) === 'commercialRegister' ? result.fileUrl : previous.commercialRegisterFile,
          }))
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            handleApiError(error)
            return
          }
          setUploadError(slotId, getUserErrorMessage(error, t))
        }
      })
    },
    [
      handleApiError,
      t,
      uploadRejectionMessage,
      dismissUploadError,
      runUpload,
      setUploadError,
    ],
  )

  const removeDocument = useCallback(
    async (localId: string) => {
      const document = form.documents.find((entry) => entry.localId === localId)
      if (!document) return
      try {
        if (document.fileName) await deleteApplicationDocument(document.fileName)
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) {
          handleApiError(error)
          return
        }
      }
      setForm((previous) => ({
        ...previous,
        documents: previous.documents.filter((entry) => entry.localId !== localId),
        commercialRegisterFile:
          documentGroupForSlot(document.slotId) === 'commercialRegister'
            ? commercialRegisterUrl(previous.documents.filter((entry) => entry.localId !== localId))
            : previous.commercialRegisterFile,
      }))
    },
    [form.documents, handleApiError],
  )

  // one document with two upload points, as on the client's form
  const uploadCommercialRegister = useCallback((file: File) => uploadDocument('commercialRegister', file), [uploadDocument])

  const syncClientProfile = useCallback(async () => {
    if (!clientId) return
    const snapshot = orgProfileRef.current
    if (!snapshot) return
    const payload = profilePayloadFromForm(form, snapshot)
    try {
      const updated = await saveCabClientCompanyProfile(clientId, payload)
      orgProfileRef.current = {
        ...snapshot,
        profile: payload.profile ?? snapshot.profile,
        address: payload.address ?? snapshot.address,
        status: updated.status,
      }
    } catch {
      // Best-effort — the application draft is the primary save
    }
  }, [clientId, form])

  const saveDraft = useCallback(async (): Promise<boolean> => {
    if (!clientId) {
      setNotification({
        type: 'error',
        message: t('cab.applicationSubmission.selectClientHint'),
      })
      return false
    }
    if (status !== 'DRAFT') return true
    setSaving(true)
    setNotification(null)
    try {
      await waitForPendingBranchSaves()
      const payload = payloadFromForm(form, t)
      let id = applicationId
      if (id) {
        await updateCabClientCertificationApplicationDraft(clientId, id, payload)
      } else {
        const created = await createCabClientCertificationApplication(clientId, payload)
        id = created.id
        persistIds(clientId, id)
      }
      if (id) saveApplicationLocalExtras(id, form)
      await syncClientProfile()
      setNotification({
        type: 'success',
        message: t('accreditation.messages.draftSaved'),
      })
      return true
    } catch (error) {
      handleApiError(error)
      return false
    } finally {
      setSaving(false)
    }
  }, [
    applicationId,
    clientId,
    form,
    handleApiError,
    persistIds,
    status,
    syncClientProfile,
    t,
    waitForPendingBranchSaves,
  ])

  const submit = useCallback(async (): Promise<boolean> => {
    if (!clientId) return false
    if (status !== 'DRAFT') return true
    setSubmitting(true)
    setNotification(null)
    try {
      await waitForPendingBranchSaves()
      const payload = payloadFromForm(form, t)
      let id = applicationId
      if (id) {
        await updateCabClientCertificationApplicationDraft(clientId, id, payload)
      } else {
        const created = await createCabClientCertificationApplication(clientId, payload)
        id = created.id
        persistIds(clientId, id)
      }
      const result = await submitCabClientCertificationApplication(clientId, id)
      setStatus(result.status)
      setOrderNumber(result.orderNumber ?? null)
      setNotification({
        type: 'success',
        message: t('accreditation.messages.submitted', {
          orderNumber: result.orderNumber ?? '',
        }),
      })
      return true
    } catch (error) {
      handleApiError(error)
      return false
    } finally {
      setSubmitting(false)
    }
  }, [
    applicationId,
    clientId,
    form,
    handleApiError,
    persistIds,
    status,
    t,
    waitForPendingBranchSaves,
  ])

  const contextValue = useMemo<ApplicationFormContextValue>(() => {
    const readOnly = status !== 'DRAFT'
    return {
      form,
      update: readOnly ? () => undefined : update,
      updateBranch: readOnly ? () => undefined : updateBranch,
      addBranch: readOnly ? () => -1 : addBranch,
      removeBranch: readOnly ? () => undefined : removeBranch,
      saveOrgBranch: readOnly ? () => undefined : saveOrgBranch,
      setSpecAnswer: readOnly ? () => undefined : setSpecAnswer,
      uploadDocument: readOnly ? async () => undefined : uploadDocument,
      removeDocument: readOnly ? async () => undefined : removeDocument,
      uploadCommercialRegister: readOnly
        ? async () => undefined
        : uploadCommercialRegister,
      orgBranches,
      applicationId,
      status,
      // The CAB-side submission page has no client status history to show.
      statusHistory: [],
      saving,
      uploading: uploadState.uploadingIds.length > 0,
      uploadingSlots: uploadState.uploadingIds,
      // Partial<Record<...>> is the same shape the context declares
      documentUploadErrors: uploadState.errors as Record<string, string>,
      dismissDocumentUploadError: uploadState.dismissError,
      notify,
      handleApiError,
      readOnly,
    }
  }, [
    addBranch,
    applicationId,
    form,
    handleApiError,
    notify,
    orgBranches,
    removeBranch,
    removeDocument,
    saveOrgBranch,
    saving,
    setSpecAnswer,
    status,
    update,
    updateBranch,
    uploadCommercialRegister,
    uploadDocument,
    uploadState.dismissError,
    uploadState.errors,
    uploadState.uploadingIds,
  ])

  return {
    contextValue,
    form,
    update,
    clientId,
    applicationId,
    loading,
    saving,
    submitting,
    status,
    orderNumber,
    notification,
    loadError,
    reload,
    saveDraft,
    submit,
  }
}
