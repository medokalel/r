import { useTranslation } from 'react-i18next'
import { SignaturePad } from '@/components/ui/SignaturePad'
import { SectionCard } from '@/components/dashboard/cab/ReviewPrimitives'
import { FormLabel } from '@/components/ui/FormField'
import { fieldInputClassName } from '@/components/ui/fieldStyles'
import type { CertificateLanguage, LocalizedText } from '@/lib/api/cabCertificatesApi'
import type { CertificateEdits } from '@/lib/certificatePreparationForm'
import { cn } from '@/lib/utils'

interface Props {
  edits: CertificateEdits
  onChange: (edits: CertificateEdits) => void
  /** The language the certificate is printed in: every translated field edits this language only. */
  language: CertificateLanguage
  disabled: boolean
}

function Input({ label, value, onChange, disabled, rows, ltr, locked, placeholder, script, required }: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled: boolean
  rows?: number
  ltr?: boolean
  /** Shown grayed out: the value comes from stored data and cannot be changed here. */
  locked?: boolean
  placeholder?: string
  /** Typed in script lettering, like a handwritten signature. */
  script?: boolean
  required?: boolean
}) {
  const className = cn(fieldInputClassName, 'w-full px-3', rows ? 'py-2.5' : 'h-11', locked && 'cursor-not-allowed bg-[#f3f4f6] text-neutral-500', script && 'text-[22px]')
  const id = `cert-edit-${label.replace(/\W+/g, '-')}`
  return (
    <div className="flex flex-col gap-1.5">
      <FormLabel htmlFor={id} variant="compact" required={required}>{label}</FormLabel>
      {rows ? (
        <textarea id={id} rows={rows} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={cn(className, 'resize-y')} />
      ) : (
        <input id={id} type="text" value={value} disabled={disabled || locked} placeholder={placeholder} dir={ltr ? 'ltr' : undefined} style={script ? { fontFamily: '"Segoe Script", "Brush Script MT", cursive' } : undefined} onChange={(e) => onChange(e.target.value)} className={className} />
      )}
    </div>
  )
}

/**
 * Everything printed on the certificate, editable. The values start as the stored CAB profile and client
 * data; whatever is changed here is what the issued certificate prints.
 */
export function CertificateContentEditor({ edits, onChange, language, disabled }: Props) {
  const { t } = useTranslation()
  const label = (key: string) => t(`cab.certificatePrepare.editor.${key}`)
  const { issuer, content, standard } = edits

  const loc = (text: LocalizedText, value: string): LocalizedText => ({ ...text, [language]: value })
  const setIssuer = (patch: Partial<CertificateEdits['issuer']>) => onChange({ ...edits, issuer: { ...issuer, ...patch } })
  const setContent = (patch: Partial<CertificateEdits['content']>) => onChange({ ...edits, content: { ...content, ...patch } })
  const setAddress = (value: string) =>
    setIssuer({ addressLines: value.split('\n').map((line, i) => ({ ...(issuer.addressLines[i] ?? { en: '', ar: '' }), [language]: line })) })

  return (
    <SectionCard title={label('title')}>
      <p className="mb-4 text-[13px] text-neutral-500">{label('hint')}</p>

      <h3 className="mb-3 text-[14px] font-bold text-neutral-900">{label('issuerSection')}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label={label('issuerName')} value={issuer.name[language]} disabled={disabled} onChange={(v) => setIssuer({ name: loc(issuer.name, v) })} />
        <Input label={label('tagline')} value={issuer.tagline} disabled={disabled} onChange={(v) => setIssuer({ tagline: v })} />
        <div className="sm:col-span-2">
          <Input label={label('address')} rows={2} value={issuer.addressLines.map((l) => l[language]).join('\n')} disabled={disabled} onChange={setAddress} />
        </div>
        <Input label={label('website')} ltr value={issuer.website} disabled={disabled} onChange={(v) => setIssuer({ website: v })} />
        <Input label={label('email')} ltr value={issuer.email} disabled={disabled} onChange={(v) => setIssuer({ email: v })} />
        <Input label={label('phone')} ltr value={issuer.phone} disabled={disabled} onChange={(v) => setIssuer({ phone: v })} />
        <Input label={label('workingHours')} value={issuer.workingHours[language]} disabled={disabled} onChange={(v) => setIssuer({ workingHours: loc(issuer.workingHours, v) })} />
        <Input label={label('formCode')} ltr value={issuer.formCode} disabled={disabled} onChange={(v) => setIssuer({ formCode: v })} />
        <Input label={label('version')} ltr value={issuer.version} disabled={disabled} onChange={(v) => setIssuer({ version: v })} />
        <Input label={label('accreditationName')} value={issuer.accreditation.name[language]} disabled={disabled} onChange={(v) => setIssuer({ accreditation: { ...issuer.accreditation, name: loc(issuer.accreditation.name, v) } })} />
        <Input label={label('accreditationAddress')} value={issuer.accreditation.address[language]} disabled={disabled} onChange={(v) => setIssuer({ accreditation: { ...issuer.accreditation, address: loc(issuer.accreditation.address, v) } })} />
      </div>

      <h3 className="mb-3 mt-6 text-[14px] font-bold text-neutral-900">{label('clientSection')}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label={label('tradeName')} value={content.tradeName[language]} disabled={disabled} onChange={(v) => setContent({ tradeName: loc(content.tradeName, v) })} />
        <Input label={label('clientName')} value={content.clientName[language]} disabled={disabled} onChange={(v) => setContent({ clientName: loc(content.clientName, v) })} />
        <div className="sm:col-span-2">
          <Input label={label('clientAddress')} rows={2} value={content.clientAddress[language]} disabled={disabled} onChange={(v) => setContent({ clientAddress: loc(content.clientAddress, v) })} />
        </div>
        <div className="sm:col-span-2">
          <Input label={label('scope')} rows={4} value={content.scope[language]} disabled={disabled} onChange={(v) => setContent({ scope: loc(content.scope, v) })} />
        </div>
      </div>

      <h3 className="mb-3 mt-6 text-[14px] font-bold text-neutral-900">{label('standardSection')}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Input label={label('standardCode')} ltr value={standard.code} disabled={disabled} onChange={(v) => onChange({ ...edits, standard: { ...standard, code: v } })} />
          <p className="mt-1 text-[12px] text-neutral-500">{label('standardCodeHint')}</p>
        </div>
        <Input label={label('systemName')} value={standard.systemNames[language]} disabled={disabled} onChange={(v) => onChange({ ...edits, standard: { ...standard, systemNames: loc(standard.systemNames, v) } })} />
        <div className="sm:col-span-2">
          <FormLabel htmlFor="cert-edit-signature" variant="compact">{label('signature')}</FormLabel>
          <SignaturePad
            value={edits.signature}
            disabled={disabled}
            onChange={(v) => onChange({ ...edits, signature: v })}
            drawLabel={label('signatureDraw')}
            typeLabel={label('signatureType')}
            clearLabel={label('signatureClear')}
            typePlaceholder={label('signaturePlaceholder')}
          />
          <p className="mt-1 text-[12px] text-neutral-500">{label('signatureHint')}</p>
        </div>
        <Input required label={label('signatoryName')} value={edits.signatoryName} disabled={disabled} onChange={(v) => onChange({ ...edits, signatoryName: v })} />
        <Input required label={label('signatoryTitle')} value={edits.signatoryTitle[language]} disabled={disabled} onChange={(v) => onChange({ ...edits, signatoryTitle: loc(edits.signatoryTitle, v) })} />
      </div>
    </SectionCard>
  )
}
