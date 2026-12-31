import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getAnnualValidityDate } from '@/components/dashboard/cab/certificate/certificateTemplates'
import { apiRequest } from '@/lib/api/client'
import { todayIso } from '@/lib/api/nonconformityRegister'

interface Verification {
  certificateNumber: string
  status: string
  clientName: string
  standard: string
  scope: string
  issuedBy: string
  effectiveDate: string | null
  expiryDate: string | null
}

const localDate = (iso: string) => new Date(`${iso}T00:00:00`)
/** As printed: one year, or the end of the cycle when that is sooner. */
const annualValidity = ({ effectiveDate, expiryDate }: Verification) =>
  effectiveDate && expiryDate ? todayIso(getAnnualValidityDate(localDate(effectiveDate), localDate(expiryDate))) : expiryDate

/** Public page a certificate's QR code opens: confirms the certificate exists and shows its live status. */
export function VerifyCertificatePage() {
  const { certificateNumber = '' } = useParams()
  const [result, setResult] = useState<Verification | 'notFound' | null>(null)

  useEffect(() => {
    apiRequest<Verification>(`/public/certificates/verify/${encodeURIComponent(certificateNumber)}`)
      .then(setResult)
      .catch(() => setResult('notFound'))
  }, [certificateNumber])

  const valid = result && result !== 'notFound' && result.status === 'ISSUED'
  const rows = result && result !== 'notFound'
    ? [['Certificate No.', result.certificateNumber], ['Client', result.clientName], ['Standard', result.standard], ['Scope', result.scope], ['Issued by', result.issuedBy], ['Valid from', result.effectiveDate], ['Certificate validity date', annualValidity(result)], ['Cycle end', result.expiryDate]]
    : []

  return (
    <div className="min-h-screen bg-[#f9fafb]">
      <header className="border-b border-[#ececec] bg-white">
        <div className="mx-auto flex max-w-xl items-center justify-between px-6 py-4">
          <img src="/casco-logo.svg" alt="iCASCO" className="h-9 w-auto" />
          <span className="text-[12px] font-medium text-neutral-500">Certificate verification</span>
        </div>
      </header>
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-6 py-8">
        <div>
          <h1 className="text-[24px] font-bold text-neutral-900">Verify a certificate</h1>
          <p className="mt-1 text-[14px] text-neutral-500">Live status of the certificate you scanned, straight from the issuing certification body's records.</p>
        </div>
        {result === null && <p className="text-neutral-500">Checking…</p>}
        {result === 'notFound' && (
          <div className="rounded-[16px] border border-red-200 bg-red-50 p-5 font-semibold text-red-700">No certificate with this number was found.</div>
        )}
        {result && result !== 'notFound' && (
          <section className="overflow-hidden rounded-[16px] border border-[#ececec] bg-white">
            <div className={`flex items-center gap-3 px-6 py-4 font-semibold ${valid ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              <span className={`flex size-7 items-center justify-center rounded-full text-white ${valid ? 'bg-green-600' : 'bg-red-600'}`}>{valid ? '✓' : '!'}</span>
              {valid ? 'This certificate is valid.' : `This certificate is not valid (${result.status.toLowerCase()}).`}
            </div>
            <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-4 p-6 text-[14px]">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-neutral-500">{k}</dt>
                  <dd className="font-semibold text-neutral-900">{v || '—'}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <p className="text-center text-[12px] text-neutral-400">Powered by iCASCO · Certification management platform</p>
      </main>
    </div>
  )
}
