import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { CountryCode } from "@/lib/countries";
import { useIpLocation } from "@/hooks/useIpLocation";
import { ApiError } from "@/lib/api/client";
import { getUserErrorMessage, isNetworkError, logTechnicalError } from "@/lib/errorMessages";
import { formatCertificationSubmitError } from "@/components/dashboard/entityData/applicationFieldErrors";
import { clearAuthSession } from "@/lib/authStorage";
import {
  createDraftApplication,
  deleteApplicationDocument,
  getApplication,
  submitApplication,
  updateDraftApplication,
  uploadApplicationDocument,
  type ApplicationStatus,
  type ApplicationStatusHistoryEntry,
} from "@/lib/api/certificationApplicationApi";
import {
  getOrganizationProfile,
  saveOrganizationProfile,
  createBranch as createOrgBranch,
  type OrganizationProfileData,
  type OrgBranch,
} from "@/lib/api/organizationProfileApi";
import {
  formValuesFromApplication,
  payloadFromForm,
  prefillFromOrganization,
  withProfileDocuments,
  profilePayloadFromForm,
  saveApplicationLocalExtras,
} from "@/components/dashboard/entityData/applicationMappers";
import { listClientQuotations } from "@/lib/api/clientQuotationsApi";
import { listClientAgreements } from "@/lib/api/cabCertificationAgreementsApi";
import type { ApplicationFormContextValue } from "@/components/dashboard/entityData/ApplicationFormContext";
import { acceptedFormatsLabel } from '@/lib/fileUpload'
import { commercialRegisterUrl, documentGroupForSlot, stampedOriginalName, withUploadedDocument } from '@/lib/documentSlots'
import {
  createEmptyBranch,
  DOCUMENT_SLOT_TYPES,
  DOCUMENT_UPLOAD_LIMITS,
  documentUploadRejection,
  EMPTY_APPLICATION_FORM,
  MAX_DOCUMENT_SIZE_MB,
  withSpecAnswer,
  type ApplicationFormValues,
  type ApplicationNotification,
  type BranchFormValues,
  type DocumentUploadRejection,
} from "@/components/dashboard/entityData/applicationTypes";

const NOTIFICATION_TIMEOUT_MS = 5000;

export interface ApplicationState {
  contextValue: ApplicationFormContextValue;
  loading: boolean;
  saving: boolean;
  submitting: boolean;
  status: ApplicationStatus;
  orderNumber: string | null;
  notification: ApplicationNotification | null;
  loadError: "rateLimit" | "generic" | "notFound" | "forbidden" | "network" | null;
  reload: () => void;
  saveDraft: () => Promise<boolean>;
  submit: () => Promise<boolean>;
}

export function useApplicationState(): ApplicationState {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [form, setForm] = useState<ApplicationFormValues>(
    EMPTY_APPLICATION_FORM,
  );
  const [applicationId, setApplicationId] = useState<string | null>(
    searchParams.get("id"),
  );
  const [status, setStatus] = useState<ApplicationStatus>("DRAFT");
  const [statusHistory, setStatusHistory] = useState<ApplicationStatusHistoryEntry[]>([]);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(searchParams.get("id")));
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingSlots, setUploadingSlots] = useState<string[]>([]);
  const [documentUploadErrors, setDocumentUploadErrors] = useState<
    Record<string, string>
  >({});
  const [notification, setNotification] =
    useState<ApplicationNotification | null>(null);
  const [loadError, setLoadError] = useState<
    "rateLimit" | "generic" | "notFound" | "forbidden" | "network" | null
  >(
    null,
  );
  const [reloadKey, setReloadKey] = useState(0);
  const [orgBranches, setOrgBranches] = useState<OrgBranch[]>([]);
  const orgBranchIdsRef = useRef<string[]>([]);
  const orgProfileRef = useRef<OrganizationProfileData | null>(null);
  const nextBranchIdRef = useRef(2);
  const ipLocation = useIpLocation();
  const ipDefaultsBlockedRef = useRef(false);

  // Marked true the moment the user (or a UI control) explicitly sets the
  // mobile country code, so the IP-based default below never overwrites it.
  const mobileCodeTouchedRef = useRef(false)

  const update = useCallback(
    <K extends keyof ApplicationFormValues>(key: K, value: ApplicationFormValues[K]) => {
      if (key === 'mobileCountryCode') mobileCodeTouchedRef.current = true
      setForm((prev) => {
        const next = { ...prev, [key]: value }
        // a form that is not saved yet leaves nothing in the browser, so the next new one starts empty
        if (applicationId) saveApplicationLocalExtras(applicationId, next, { includeDraftSnapshot: true })
        return next
      })
    },
    [applicationId]
  );

  const notify = useCallback(
    (n: ApplicationNotification) => setNotification(n),
    [],
  );

  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(
      () => setNotification(null),
      NOTIFICATION_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [notification]);

  const handleApiError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        clearAuthSession();
        navigate("/login", { replace: true });
        return;
      }
      setNotification({ type: "error", message: formatCertificationSubmitError(error, t) });
    },
    [navigate, t],
  );

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  // Load an existing application when arriving with ?id=… (e.g. continuing a draft)
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    (async () => {
      try {
        const [app, organization] = await Promise.all([
          getApplication(id),
          getOrganizationProfile().catch(() => null),
        ]);
        if (cancelled) return;
        setApplicationId(app.id);
        setStatus(app.status);
        setStatusHistory(app.statusHistory ?? []);
        setOrderNumber(app.orderNumber ?? null);
        const values = formValuesFromApplication(app);
        nextBranchIdRef.current = values.branches.length + 1;
        // A saved country/mobile wins over the IP-based default
        if (app.legalInfo?.country || app.legalInfo?.mobile) {
          ipDefaultsBlockedRef.current = true;
        }
        setForm(app.status === "DRAFT" ? withProfileDocuments(values, organization?.documents) : values);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          clearAuthSession();
          navigate("/login", { replace: true });
          return;
        }
        logTechnicalError(error);
        if (error instanceof ApiError) {
          if (error.status === 429) setLoadError("rateLimit");
          else if (error.status === 404) setLoadError("notFound");
          else if (error.status === 403) setLoadError("forbidden");
          else setLoadError("generic");
        } else {
          setLoadError(isNetworkError(error) ? "network" : "generic");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  // Default the country, city, and phone code from the visitor's IP until the
  // user (or a loaded draft) provides real values
  useEffect(() => {
    if (loading || ipDefaultsBlockedRef.current || !ipLocation?.countryCode) return
    ipDefaultsBlockedRef.current = true
    const code = ipLocation.countryCode as CountryCode
    setForm((prev) => ({
      ...prev,
      country: prev.country ?? code,
      mobileCountryCode: mobileCodeTouchedRef.current ? prev.mobileCountryCode : code,
    }))
  }, [ipLocation, loading]);

  // The organization profile supplies the branch ids that application branches
  // reference (sourceBranchId) and prefills a brand-new application's legal data
  useEffect(() => {
    const editingId = searchParams.get("id");
    let cancelled = false;
    (async () => {
      try {
        const data = await getOrganizationProfile();
        if (cancelled) return;
        orgProfileRef.current = data;
        if (data.cabName?.trim()) {
          setForm((prev) => (prev.targetCabName.trim() ? prev : { ...prev, targetCabName: data.cabName!.trim() }));
        }
        setOrgBranches(data.branches ?? []);
        orgBranchIdsRef.current = (data.branches ?? []).map(
          (branch) => branch.id,
        );
        if (!editingId) {
          setForm((prev) => prefillFromOrganization(prev, data));
        }
      } catch {
        // Prefill is best-effort; the draft can still be saved without it
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resolve the client's linked CAB name from issued offers or agreements when present
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [quotations, agreements] = await Promise.all([
          listClientQuotations().catch(() => []),
          listClientAgreements().catch(() => []),
        ]);
        if (cancelled) return;
        const linkedCab =
          quotations.find((q) => q.quotation.cabName?.trim())?.quotation.cabName?.trim() ||
          agreements.find((a) => (a.values.cabName || a.values.cabLegalNameEn)?.trim())?.values.cabName?.trim() ||
          agreements.find((a) => a.values.cabLegalNameEn?.trim())?.values.cabLegalNameEn?.trim() ||
          "";
        if (linkedCab) {
          setForm((prev) => (prev.targetCabName.trim() ? prev : { ...prev, targetCabName: linkedCab }));
        }
      } catch {
        // Optional discovery
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateBranch = useCallback(
    (localId: number, patch: Partial<BranchFormValues>) => {
      setForm((prev) => ({
        ...prev,
        branches: prev.branches.map((branch) =>
          branch.localId === localId ? { ...branch, ...patch } : branch,
        ),
      }));
    },
    [],
  );

  const addBranch = useCallback((): number => {
    const localId = nextBranchIdRef.current++;
    setForm((prev) => ({
      ...prev,
      branches: [...prev.branches, createEmptyBranch(localId)],
    }));
    return localId;
  }, []);

  const removeBranch = useCallback((localId: number) => {
    setForm((prev) => ({
      ...prev,
      branches: prev.branches.filter((branch) => branch.localId !== localId),
    }));
  }, []);

  // Tracks in-flight saveOrgBranch calls (keyed by branch localId), so we can
  // both (a) skip a duplicate call for the same row while one is running, and
  // (b) let saveDraft/submit wait for them to finish before sending the payload.
  const pendingOrgBranchSavesRef = useRef<Map<number, Promise<void>>>(
    new Map(),
  );

  const saveOrgBranch = useCallback(
    (localId: number, branchName: string, address: string) => {
      const name = branchName.trim();
      if (!name) return;
      if (pendingOrgBranchSavesRef.current.has(localId)) return;

      const promise = (async () => {
        try {
          const created = await createOrgBranch({
            branchName: name,
            address: address || undefined,
            branchType: "PERMANENT",
            employeeCount: 0,
          });
          setOrgBranches((prev) => [...prev, created]);
          updateBranch(localId, { sourceBranchId: created.id });
        } catch (error) {
          notify({ type: "error", message: getUserErrorMessage(error, t) });
        } finally {
          pendingOrgBranchSavesRef.current.delete(localId);
        }
      })();

      pendingOrgBranchSavesRef.current.set(localId, promise);
    },
    [notify, t, updateBranch],
  );

  const waitForPendingBranchSaves = useCallback(async () => {
    await Promise.all(pendingOrgBranchSavesRef.current.values());
  }, []);

  const setSpecAnswer = useCallback((questionKey: string, value: string) => {
    setForm((prev) => ({
      ...prev,
      specAnswers: withSpecAnswer(prev.specAnswers, questionKey, value),
    }));
  }, []);

  const setDocumentUploadError = useCallback(
    (slotId: string, message: string) => {
      setDocumentUploadErrors((prev) => ({ ...prev, [slotId]: message }));
    },
    [],
  );

  const dismissDocumentUploadError = useCallback((slotId: string) => {
    setDocumentUploadErrors((prev) => {
      if (!(slotId in prev)) return prev;
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  }, []);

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
  );

  const uploadDocument = useCallback(
    async (slotId: string, file: File) => {
      // Apply the API's own limits first so a rejected file never reaches the network
      const rejection = documentUploadRejection(file);
      if (rejection) {
        setDocumentUploadError(slotId, uploadRejectionMessage(rejection, file));
        return;
      }
      dismissDocumentUploadError(slotId);
      setUploading(true);
      setUploadingSlots((prev) =>
        prev.includes(slotId) ? prev : [...prev, slotId],
      );
      try {
        const result = await uploadApplicationDocument(file);
        const entry = {
          localId: crypto.randomUUID(),
          slotId,
          documentType: DOCUMENT_SLOT_TYPES[slotId] ?? "OTHER",
          fileUrl: result.fileUrl,
          filePath: result.filePath,
          fileName: result.fileName,
          // The label travels in the name the client and the CAB read, never in
          // fileName, which is the key the server deletes by.
          originalName: stampedOriginalName(slotId, file.name),
          mimeType: result.mimeType,
          fileSize: result.sizeBytes,
          uploadedAt: new Date().toISOString(),
        };
        setForm((prev) => ({
          ...prev,
          documents: withUploadedDocument(prev.documents, entry),
          // The legal identity step keeps the commercial register on the
          // application's legal info, so either upload point fills that field.
          commercialRegisterFile:
            documentGroupForSlot(slotId) === 'commercialRegister'
              ? result.fileUrl
              : prev.commercialRegisterFile,
        }));
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          handleApiError(error);
          return;
        }
        // Stays next to the drop zone; the toast alone clears after 5 seconds
        setDocumentUploadError(slotId, getUserErrorMessage(error, t));
      } finally {
        setUploading(false);
        setUploadingSlots((prev) => prev.filter((id) => id !== slotId));
      }
    },
    [
      dismissDocumentUploadError,
      handleApiError,
      setDocumentUploadError,
      t,
      uploadRejectionMessage,
    ],
  );

  const removeDocument = useCallback(
    async (localId: string) => {
      const doc = form.documents.find((entry) => entry.localId === localId);
      if (!doc) return;
      try {
        if (doc.fileName) await deleteApplicationDocument(doc.fileName);
      } catch (error) {
        // A missing file on the server should not block removing it from the form
        if (!(error instanceof ApiError && error.status === 404)) {
          handleApiError(error);
          return;
        }
      }
      setForm((prev) => ({
        ...prev,
        documents: prev.documents.filter((entry) => entry.localId !== localId),
        // The legal info field mirrors the newest commercial register that is left.
        commercialRegisterFile:
          documentGroupForSlot(doc.slotId) === 'commercialRegister'
            ? commercialRegisterUrl(prev.documents.filter((entry) => entry.localId !== localId))
            : prev.commercialRegisterFile,
      }));
    },
    [form.documents, handleApiError],
  );

  // The commercial register is one document with two upload points (legal identity
  // and the documents step), so both go through the same slot.
  const uploadCommercialRegister = useCallback(
    (file: File) => uploadDocument('commercialRegister', file),
    [uploadDocument],
  );

  // Mirror the shared legal-identity fields back to the company profile on Next,
  // ONLY while the organization profile is still a draft (never downgrade a completed profile back to DRAFT).
  const syncOrganizationProfile = useCallback(async () => {
    const snapshot = orgProfileRef.current;
    if (!snapshot) return;
    if (snapshot.status && snapshot.status.toUpperCase() !== "DRAFT") return;
    const payload = profilePayloadFromForm(form, snapshot);
    try {
      const updated = await saveOrganizationProfile(payload);
      orgProfileRef.current = {
        ...snapshot,
        profile: payload.profile ?? snapshot.profile,
        address: payload.address ?? snapshot.address,
        status: updated.status,
      };
    } catch {
      // Ignore — the application draft is the primary save here
    }
  }, [form]);

  const saveDraft = useCallback(async (): Promise<boolean> => {
    // Submitted applications (except DRAFT or REJECTED being resubmitted) can be browsed but no longer edited
    if (status !== "DRAFT" && status !== "REJECTED") return true;
    setSaving(true);
    setNotification(null);
    try {
      await waitForPendingBranchSaves();
      const payload = payloadFromForm(form, t);
      let id = applicationId;
      if (id && status === "DRAFT") {
        await updateDraftApplication(id, payload);
      } else {
        const created = await createDraftApplication(payload);
        id = created.id;
        setApplicationId(id);
        setStatus("DRAFT");
        setSearchParams({ id }, { replace: true });
      }
      if (id) saveApplicationLocalExtras(id, form);
      await syncOrganizationProfile();
      setNotification({
        type: "success",
        message: t("accreditation.messages.draftSaved"),
      });
      return true;
    } catch (error) {
      handleApiError(error);
      return false;
    } finally {
      setSaving(false);
    }
  }, [
    applicationId,
    form,
    handleApiError,
    setSearchParams,
    status,
    syncOrganizationProfile,
    t,
    waitForPendingBranchSaves,
  ]);

  const submit = useCallback(async (): Promise<boolean> => {
    if (status !== "DRAFT" && status !== "REJECTED") return true;
    setSubmitting(true);
    setNotification(null);
    try {
      await waitForPendingBranchSaves();
      const payload = payloadFromForm(form, t);
      let id = applicationId;
      if (id && status === "DRAFT") {
        await updateDraftApplication(id, payload);
      } else {
        const created = await createDraftApplication(payload);
        id = created.id;
        setApplicationId(id);
        setStatus("DRAFT");
        setSearchParams({ id }, { replace: true });
      }
      if (id) saveApplicationLocalExtras(id, form);
      const result = await submitApplication(id);
      setStatus(result.status);
      setOrderNumber(result.orderNumber);
      setNotification({
        type: "success",
        message: t("accreditation.messages.submitted", {
          orderNumber: result.orderNumber,
        }),
      });
      return true;
    } catch (error) {
      handleApiError(error);
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [
    applicationId,
    form,
    handleApiError,
    setSearchParams,
    status,
    t,
    waitForPendingBranchSaves,
  ]);

  // Persist local extras & readiness selections immediately so browser refresh never loses answers
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (loading || !applicationId) return;
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }
    saveApplicationLocalExtras(applicationId, form, {
      includeDraftSnapshot: status === "DRAFT",
    });
  }, [applicationId, form, loading, status]);

  const contextValue = useMemo<ApplicationFormContextValue>(
    () => ({
      form,
      update,
      updateBranch,
      addBranch,
      removeBranch,
      saveOrgBranch,
      setSpecAnswer,
      uploadDocument,
      removeDocument,
      uploadCommercialRegister,
      // a sent application is only read; the same rule as on the CAB's page
      ...(status !== 'DRAFT' && {
        update: () => undefined,
        updateBranch: () => undefined,
        addBranch: () => -1,
        removeBranch: () => undefined,
        saveOrgBranch: () => undefined,
        setSpecAnswer: () => undefined,
        uploadDocument: async () => undefined,
        removeDocument: async () => undefined,
        uploadCommercialRegister: async () => undefined,
      }),
      orgBranches,
      applicationId,
      status,
      statusHistory,
      saving,
      // Either kind of upload in flight keeps the file pickers disabled
      uploading: uploading || uploadingSlots.length > 0,
      uploadingSlots,
      documentUploadErrors,
      dismissDocumentUploadError,
      notify,
      handleApiError,
      readOnly: status !== 'DRAFT',
    }),
    [
      form,
      update,
      updateBranch,
      addBranch,
      removeBranch,
      saveOrgBranch,
      setSpecAnswer,
      uploadDocument,
      removeDocument,
      uploadCommercialRegister,
      orgBranches,
      applicationId,
      status,
      statusHistory,
      saving,
      uploading,
      uploadingSlots,
      documentUploadErrors,
      dismissDocumentUploadError,
      notify,
      handleApiError,
    ],
  );

  return {
    contextValue,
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
  };
}
