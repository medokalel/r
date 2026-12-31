import { getAnnualValidityDate } from '@/components/dashboard/cab/certificate/certificateTemplates'
import { todayIso } from '@/lib/api/nonconformityRegister'
import { useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { askPdfLanguage } from '@/lib/pdfLanguage'
import { CertificatePreview } from '@/components/dashboard/cab/certificate/CertificatePreview'
import { AccreditationHeader } from '@/components/dashboard/AccreditationHeader'
import { AppIcon, CertificateBadgeIcon, DocumentFileIcon } from '@/components/icons'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { getClientCertificate, type ClientCertificate } from '@/lib/api/clientCertificatesApi'
import { certificatePreviewData } from '@/lib/clientCertificateDocument'
import {
  CLIENT_CERTIFICATE_STATUS_STYLES,
  clientCertificateStatusLabelKey,
  formatCertificateDate,
  splitStandards,
  type ClientCertificateStatus,
} from '@/lib/clientCertificates'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

/** Printing shows the certificate alone: the page's own chrome is `print:hidden`, and the
 *  app shell around it (sidebar, header) is hidden here so a saved PDF is the document. */
const PRINT_CSS = `
  @media print {
    @page { size: A4 portrait; margin: 8mm; }
    body * { visibility: hidden; }
    #client-certificate-document, #client-certificate-document * { visibility: visible; }
    #client-certificate-document {
      position: absolute;
      inset-inline-start: 0;
      top: 0;
      width: 100%;
      margin: 0;
      padding: 0;
      border: 0;
    }
  }
`

type LoadState = 'loading' | 'ready' | 'missing' | 'failed'

function StatusBadge({ status }: { status: ClientCertificateStatus }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-[4px] px-3 py-1 text-[12px] font-medium',
        CLIENT_CERTIFICATE_STATUS_STYLES[status],
      )}
    >
      {t(clientCertificateStatusLabelKey(status))}
    </span>
  )
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-[#f1f2f4] py-3 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-4">
      <p className="text-[13px] text-neutral-500 sm:w-44 sm:shrink-0">{label}</p>
      <div className="min-w-0 text-[14px] text-neutral-900">{children}</div>
    </div>
  )
}

/** One issued certificate, opened by the client: its record and, when published, the document. */
export function ClientCertificateDetailsPage() {
  const { certificateId = '' } = useParams<{ certificateId: string }>()
  const { t, i18n } = useTranslation()
  const [state, setState] = useState<LoadState>('loading')
  const [certificate, setCertificate] = useState<ClientCertificate | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    setState('loading')
    getClientCertificate(certificateId)
      .then((result) => {
        if (!active) return
        setCertificate(result)
        setState(result ? 'ready' : 'missing')
      })
      .catch(() => active && setState('failed'))
    return () => {
      active = false
    }
  }, [certificateId, reload])

  const [pdfLanguage, setPdfLanguage] = useState<'en' | 'ar'>()
  const preview = useMemo(
    () => (certificate?.document ? certificatePreviewData(certificate.document, pdfLanguage) : null),
    [certificate, pdfLanguage],
  )
  const printCertificate = async () => {
    const pdf = await askPdfLanguage()
    if (!pdf) return
    flushSync(() => setPdfLanguage(pdf.lang)) // the certificate on the page is what gets printed
    window.addEventListener('afterprint', () => setPdfLanguage(undefined), { once: true })
    window.print()
  }

  const item = certificate?.item
  const withheld = item?.status === 'SUSPENDED' || item?.status === 'WITHDRAWN'
  const formatDate = (value: string | null | undefined) => formatCertificateDate(value, i18n.language)

  return (
    <AppLayout>
      <style>{PRINT_CSS}</style>
      <div className="print:hidden">
        <AccreditationHeader titleKey="clientCertificates.pageTitle" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-3 pb-28 sm:p-5 sm:pb-28 md:pb-5">
        <Link
          to={ROUTES.certificates}
          className="self-start text-[14px] font-medium text-primary hover:underline print:hidden"
          data-testid="client-certificate-back"
        >
          {t('clientCertificates.backToList')}
        </Link>

        {state === 'loading' ? (
          <div className="h-[200px] animate-pulse rounded-[16px] border border-[#ececec] bg-white" />
        ) : state === 'failed' ? (
          <ErrorState
            title={t('clientCertificates.loadFailed')}
            retryLabel={t('clientCertificates.retry')}
            onRetry={() => {
              setState('loading')
              setReload((value) => value + 1)
            }}
          />
        ) : state === 'missing' || !item ? (
          <div
            className="flex flex-col items-center gap-3 rounded-[16px] border border-dashed border-[#d7dce5] bg-white px-6 py-14 text-center"
            data-testid="client-certificate-missing"
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-[#f3f6fd] text-primary">
              <AppIcon icon={CertificateBadgeIcon} size={28} />
            </span>
            <p className="text-[16px] font-semibold text-neutral-900">{t('clientCertificates.notFoundTitle')}</p>
            <p className="max-w-md text-[14px] text-neutral-600">{t('clientCertificates.notFoundSubtitle')}</p>
            <Link to={ROUTES.certificates} className="mt-1 text-[14px] font-medium text-primary hover:underline">
              {t('clientCertificates.backToList')}
            </Link>
          </div>
        ) : (
          <>
            <section className="flex flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-5 print:hidden">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-[22px] font-bold text-neutral-900" dir="ltr">
                      {item.certificateNumber}
                    </h2>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 text-[14px] text-neutral-500">{item.clientName}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {splitStandards(item.standard).map((chip) => (
                      <span
                        key={chip}
                        dir="ltr"
                        className="inline-flex max-w-full items-center whitespace-nowrap rounded-[6px] border border-[#c7d5f5] bg-[#f3f6fd] px-2 py-0.5 text-[12px] font-medium text-neutral-900"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
                {preview ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 whitespace-nowrap"
                    onClick={() => void printCertificate()}
                    data-testid="client-certificate-print"
                  >
                    {t('clientCertificates.print')}
                  </Button>
                ) : null}
              </div>

              <div>
                <DetailRow label={t('clientCertificates.details.standard')}>
                  <span dir="ltr">{item.standard}</span>
                </DetailRow>
                <DetailRow label={t('clientCertificates.details.scope')}>{item.scope || '—'}</DetailRow>
                <DetailRow label={t('clientCertificates.issueDate')}>
                  <bdi>{formatDate(item.issuedAt)}</bdi>
                </DetailRow>
                {preview && (
                  <DetailRow label={t('clientCertificates.validityDate')}>
                    <bdi>{formatDate(todayIso(getAnnualValidityDate(preview.initialCertificationDate, preview.validUntil)))}</bdi>
                  </DetailRow>
                )}
                <DetailRow label={t('clientCertificates.expiryDate')}>
                  <bdi>{formatDate(item.validUntil)}</bdi>
                </DetailRow>
                <DetailRow label={t('clientCertificates.details.status')}>
                  <StatusBadge status={item.status} />
                </DetailRow>
              </div>
            </section>

            {preview ? (
              <section
                id="client-certificate-document"
                className="rounded-[16px] border border-[#ececec] bg-white p-4 sm:p-6 print:border-0 print:p-0"
                data-testid="client-certificate-document"
              >
                <CertificatePreview data={preview} />
              </section>
            ) : (
              <div
                className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-[#d7dce5] bg-white px-6 py-14 text-center print:hidden"
                data-testid="client-certificate-document-unavailable"
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-[#eef2fd] text-primary">
                  <AppIcon icon={DocumentFileIcon} size={26} />
                </span>
                <p className="text-[16px] font-semibold text-neutral-900">
                  {withheld ? t('clientCertificates.suspendedTitle') : t('clientCertificates.documentUnavailableTitle')}
                </p>
                <p className="max-w-md text-[13px] text-neutral-500">
                  {withheld ? t('clientCertificates.suspendedBody') : t('clientCertificates.documentUnavailableBody')}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  )
}
