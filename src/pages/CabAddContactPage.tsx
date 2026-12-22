import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { getCountryCallingCode } from 'libphonenumber-js'
import { useAddContactTourSteps } from '@/config/addContactTourSteps'
import { useIpLocation } from '@/hooks/useIpLocation'
import { createContact } from '@/lib/api/cabContactsApi'
import {
  deriveClientCode,
  listAllCabAuditClients,
  type CabAuditClientListItem,
} from '@/lib/api/clientRegistrationApi'
import type { CountryCode } from '@/lib/countries'
import { cn } from '@/lib/utils'

export function CabAddContactPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const tourSteps = useAddContactTourSteps()

  // Form State
  const [clients, setClients] = useState<CabAuditClientListItem[]>([])
  const [selectedClient, setSelectedClient] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [phonePrefix, setPhonePrefix] = useState('+966')
  const [phoneNumber, setPhoneNumber] = useState('')
  const ipLocation = useIpLocation()

  useEffect(() => {
    if (!ipLocation?.countryCode || phoneNumber.trim()) return
    try {
      const dial = getCountryCallingCode(ipLocation.countryCode as CountryCode)
      if (dial) setPhonePrefix(`+${dial}`)
    } catch {
      // Unsupported country code
    }
  }, [ipLocation, phoneNumber])
  const [linkedSites, setLinkedSites] = useState<string[]>([])
  const [isPrimaryContact, setIsPrimaryContact] = useState(false)
  const [isAuthorizedSignatory, setIsAuthorizedSignatory] = useState(false)
  const [inviteToPortal, setInviteToPortal] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    listAllCabAuditClients()
      .then((list) => {
        setClients(list)
        if (list.length > 0) setSelectedClient(deriveClientCode(list[0].id))
      })
      .catch(() => setClients([]))
  }, [])

  const matchedClient = clients.find((c) => deriveClientCode(c.id) === selectedClient)
  const currentClient = matchedClient
    ? {
        name: matchedClient.name,
        code: deriveClientCode(matchedClient.id),
        country: matchedClient.city || '—',
      }
    : { name: '—', code: '—', country: '—' }

  const handleRemoveSite = (site: string) => {
    setLinkedSites((prev) => prev.filter((s) => s !== site))
  }

  const handleAddSite = (site: string) => {
    if (!linkedSites.includes(site)) {
      setLinkedSites((prev) => [...prev, site])
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      await createContact({
        clientName: currentClient.name,
        clientCode: currentClient.code,
        country: currentClient.country,
        firstName,
        lastName,
        email,
        jobTitle,
        phoneNumber,
        phonePrefix,
        linkedSites,
        isPrimaryContact,
        isAuthorizedSignatory,
        inviteToPortal,
      })
      navigate('/cab/contacts')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <CabLayout
      sidebarVariant="contacts"
      tourId="cab-add-contact"
      tourSteps={tourSteps}
    >
      <CabHeader
        title={t('cab.contacts.addContact', 'Add contact')}
        subtitle={t('cab.contacts.addContactSubtitle', 'Create a new contact for an existing client.')}
        notificationCount={3}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-3 sm:p-5">
        {/* Page Header Bar */}
        <CabTourStep steps={tourSteps} stepId="add-contact-header">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-[20px] font-bold text-neutral-900">
                {t('cab.contacts.addContact', 'Add contact')}
              </h2>
              <p className="text-[13px] text-neutral-500 mt-0.5">
                {t('cab.contacts.addContactSubtitle', 'Create a new contact for an existing client.')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate('/cab/contacts')}
              className="flex h-11 items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
              <span>{t('cab.contacts.backToContacts', 'Back to contacts')}</span>
            </button>
          </div>
        </CabTourStep>

        {/* Main Form Container */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Section 1: Client Association */}
          <CabTourStep steps={tourSteps} stepId="add-contact-client-association">
            <div className="rounded-[16px] border border-[#ececec] bg-white p-4 sm:p-6 shadow-none">
              <h3 className="text-[16px] font-bold text-neutral-900 mb-4">
                {t('cab.contacts.sections.clientAssociation', 'Client association')}
              </h3>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-1.5">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.client', 'Client')} <span className="text-error-500">*</span>
                  </label>
                  <select
                    value={selectedClient}
                    onChange={(e) => setSelectedClient(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] text-neutral-900 focus:border-primary focus:outline-none"
                    required
                  >
                    {clients.length === 0 && (
                      <option value="">{t('common.noData', 'No clients available')}</option>
                    )}
                    {clients.map((c) => {
                      const code = deriveClientCode(c.id)
                      return (
                        <option key={c.id} value={code}>
                          {code} — {c.name}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {/* Client Info Preview Card */}
                <div className="lg:col-span-5 rounded-[12px] bg-[#e8edfc]/40 border border-[#c5d7fa] p-4">
                  <p className="text-[15px] font-bold text-neutral-900">{currentClient.name}</p>
                  <p className="text-[13px] text-neutral-500 mt-0.5">
                    {currentClient.code} &nbsp;|&nbsp; {currentClient.country}
                  </p>
                </div>
              </div>
            </div>
          </CabTourStep>

          {/* Section 2: Contact Details */}
          <CabTourStep steps={tourSteps} stepId="add-contact-details">
            <div className="rounded-[16px] border border-[#ececec] bg-white p-4 sm:p-6 shadow-none">
              <h3 className="text-[16px] font-bold text-neutral-900 mb-4">
                {t('cab.contacts.sections.contactDetails', 'Contact details')}
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* First Name */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.firstName', 'First name')} <span className="text-error-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Sara"
                    required
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                  />
                </div>

                {/* Last Name */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.lastName', 'Last name')} <span className="text-error-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Ali"
                    required
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                  />
                </div>

                {/* Email Address */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.email', 'Email address')} <span className="text-error-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    required
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                  />
                </div>

                {/* Job Title */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.jobTitle', 'Job title')}
                  </label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Quality Manager"
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                  />
                </div>

                {/* Phone Number */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.phoneNumber', 'Phone number')}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={phonePrefix}
                      onChange={(e) => setPhonePrefix(e.target.value)}
                      className="h-11 w-28 rounded-[8px] border border-[#e2e2e2] bg-white px-3 text-[14px] text-neutral-900 focus:border-primary focus:outline-none"
                    >
                      <option value="+966">+966 (SA)</option>
                      <option value="+971">+971 (UAE)</option>
                      <option value="+20">+20 (EG)</option>
                      <option value="+965">+965 (KW)</option>
                      <option value="+974">+974 (QA)</option>
                    </select>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="50 123 4567"
                      className="h-11 flex-1 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </CabTourStep>

          {/* Section 3: Additional details */}
          <CabTourStep steps={tourSteps} stepId="add-contact-additional">
            <div className="rounded-[16px] border border-[#ececec] bg-white p-4 sm:p-6 shadow-none">
              <h3 className="text-[16px] font-bold text-neutral-900 mb-4">
                {t('cab.contacts.sections.additionalDetails', 'Additional details')}
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {/* Linked site(s) */}
                <div className="space-y-2">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.linkedSites', 'Linked site(s)')}
                  </label>
                  <div className="flex min-h-[44px] flex-wrap items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white p-2">
                    {linkedSites.map((site) => (
                      <span
                        key={site}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#e8edfc] px-2.5 py-1 text-[13px] font-semibold text-primary"
                      >
                        {site}
                        <button
                          type="button"
                          onClick={() => handleRemoveSite(site)}
                          className="text-primary hover:text-red-500 font-bold ms-1"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <select
                      onChange={(e) => {
                        if (e.target.value) {
                          handleAddSite(e.target.value)
                          e.target.value = ''
                        }
                      }}
                      className="bg-transparent text-[13px] text-neutral-500 focus:outline-none cursor-pointer ms-1"
                    >
                      <option value="">+ {t('cab.contacts.addSite', 'Add Site')}</option>
                      <option value="SITE-001">SITE-001 (Riyadh HQ)</option>
                      <option value="SITE-002">SITE-002 (Jeddah Plant)</option>
                      <option value="SITE-003">SITE-003 (Dammam Warehouse)</option>
                    </select>
                  </div>
                </div>

                {/* Roles Checkboxes */}
                <div className="space-y-2">
                  <label className="text-[13px] font-medium text-neutral-800">
                    {t('cab.contacts.fields.roles', 'Roles')}
                  </label>
                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPrimaryContact}
                        onChange={(e) => setIsPrimaryContact(e.target.checked)}
                        className="size-4 rounded border-[#e2e2e2] text-primary focus:ring-primary"
                      />
                      <span className="text-[14px] text-neutral-700">
                        {t('cab.contacts.roles.primaryContact', 'Primary contact')}
                      </span>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isAuthorizedSignatory}
                        onChange={(e) => setIsAuthorizedSignatory(e.target.checked)}
                        className="size-4 rounded border-[#e2e2e2] text-primary focus:ring-primary"
                      />
                      <span className="text-[14px] text-neutral-700">
                        {t('cab.contacts.roles.authorizedSignatory', 'Authorized signatory')}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Invite to portal toggle */}
                <div className="md:col-span-2 pt-2 border-t border-[#ececec]">
                  <label className="text-[13px] font-medium text-neutral-800 block mb-2">
                    {t('cab.contacts.fields.inviteToPortal', 'Invite to portal (optional)')}
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={inviteToPortal}
                      onClick={() => setInviteToPortal((prev) => !prev)}
                      className={cn(
                        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none',
                        inviteToPortal ? 'bg-primary' : 'bg-neutral-300'
                      )}
                    >
                      <span
                        className={cn(
                          'pointer-events-none inline-block size-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                          inviteToPortal ? 'translate-x-5' : 'translate-x-0'
                        )}
                      />
                    </button>
                    <div>
                      <p className="text-[14px] font-medium text-neutral-800">
                        {inviteToPortal ? t('common.on', 'On') : t('common.off', 'Off')}
                      </p>
                      <p className="text-[12px] text-neutral-500">
                        {t('cab.contacts.inviteDesc', 'Send an invitation email to allow this contact to access the client portal.')}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CabTourStep>

          {/* Form Action Footer */}
          <CabTourStep steps={tourSteps} stepId="add-contact-actions">
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/cab/contacts')}
                className="h-11 rounded-[8px] border border-[#e2e2e2] bg-white px-5 text-[14px] font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-11 rounded-[8px] bg-primary px-6 text-[14px] font-medium text-white shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                {isSubmitting ? t('common.saving', 'Saving...') : t('cab.contacts.saveContact', 'Save contact')}
              </button>
            </div>
          </CabTourStep>
        </form>
      </div>
    </CabLayout>
  )
}

