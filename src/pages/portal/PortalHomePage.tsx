import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PortalLayout } from '@/components/layout/PortalLayout'
import { PageHeaderWithAction } from '@/components/dashboard/PageHeaderWithAction'
import {
  AppIcon,
  ArrowRightIcon,
  BuildingsIcon,
  CalendarIcon,
  CertificateBadgeIcon,
  DocumentFileIcon,
  FileTextIcon,
  MailIcon,
  MapPinIcon,
  ReceiptIcon,
  UserIcon,
} from '@/components/icons'
import {
  deriveClientCode,
  listAllCabAuditClients,
  type CabAuditClientListItem,
} from '@/lib/api/clientRegistrationApi'
import {
  listCabApplications,
  type ApplicationRegisterItem,
} from '@/lib/api/cabApplicationRegisterApi'
import { ROUTES } from '@/lib/routes'

export function PortalHomePage() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [clients, setClients] = useState<CabAuditClientListItem[]>([])
  const [applications, setApplications] = useState<ApplicationRegisterItem[]>([])
  const [selectedClientId, setSelectedClientId] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([
      listAllCabAuditClients().catch(() => []),
      listCabApplications().catch(() => []),
    ])
      .then(([clientList, appList]) => {
        if (!active) return
        setClients(clientList)
        setApplications(appList)
        if (clientList.length > 0) {
          setSelectedClientId(clientList[0].id)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null
  const clientApps = selectedClient
    ? applications.filter((a) => a.clientId === selectedClient.id)
    : applications

  const portalShortcuts = [
    {
      key: 'applications',
      title: t('cab.workspace.apps.applications', 'Applications'),
      description: t('cab.workspace.appDesc.applications', 'Review submitted client certification applications.'),
      count: clientApps.length,
      href: ROUTES.cabApplicationRegister,
      icon: FileTextIcon,
    },
    {
      key: 'agreements',
      title: t('cab.workspace.apps.certificationAgreements', 'Certification Agreements'),
      description: t('cab.workspace.appDesc.certificationAgreements', 'Manage client certification agreements and e-signatures.'),
      href: ROUTES.cabCertificationAgreements,
      icon: DocumentFileIcon,
    },
    {
      key: 'audits',
      title: t('cab.workspace.apps.auditPlanning', 'Audits & Schedule'),
      description: t('cab.workspace.appDesc.auditPlanning', 'View scheduled client audits and plans.'),
      href: ROUTES.cabAuditSchedule,
      icon: CalendarIcon,
    },
    {
      key: 'invoices',
      title: t('cab.workspace.apps.invoices', 'Invoices & Payments'),
      description: t('cab.workspace.appDesc.invoices', 'Track client invoices and payment status.'),
      href: ROUTES.cabInvoices,
      icon: ReceiptIcon,
    },
    {
      key: 'certificates',
      title: t('cab.workspace.apps.certificates', 'Issued Certificates'),
      description: t('cab.workspace.appDesc.certificates', 'Manage certificates visible in the client portal.'),
      href: ROUTES.cabCertificates,
      icon: CertificateBadgeIcon,
    },
    {
      key: 'clients',
      title: t('cab.workspace.apps.auditClients', 'Audit Clients Directory'),
      description: t('cab.workspace.appDesc.auditClients', 'View and register client organizations.'),
      count: clients.length,
      href: ROUTES.cabAuditClients,
      icon: BuildingsIcon,
    },
  ]

  return (
    <PortalLayout
      title={t('portal.title', 'Client Portal')}
      subtitle={t('portal.home.subtitle', 'Overview of client organizations, applications, audits, and shared portal records')}
    >
      <div className="flex flex-col gap-5">
        <PageHeaderWithAction
          title={t('portal.home.title', 'Client Portal')}
          subtitle={t('portal.home.subtitle', 'Overview of client organizations, applications, audits, and shared portal records')}
        />

        {/* Client Selector & Summary Card */}
        <section className="rounded-[16px] border border-[#ececec] bg-white p-5 sm:p-6">
          {loading ? (
            <p className="text-[14px] text-neutral-500">{t('common.loading', 'Loading...')}</p>
          ) : clients.length === 0 ? (
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-[18px] font-bold text-neutral-900">
                  {t('cab.clientsPage.empty', 'No clients registered yet')}
                </h2>
                <p className="mt-1 text-[14px] text-neutral-500">
                  {t('cab.workspace.appDesc.auditClients', 'Register your first audit client to manage their portal records.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/cab/clients/new')}
                className="rounded-[8px] bg-primary px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-primary/90"
              >
                {t('cab.clientsPage.addClient', 'Register Client')}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col justify-between gap-3 border-b border-[#f0f2f6] pb-4 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-3">
                  <label htmlFor="portal-client-select" className="text-[13px] font-semibold text-neutral-600">
                    {t('cab.contacts.fields.client', 'Client')}:
                  </label>
                  <select
                    id="portal-client-select"
                    value={selectedClientId}
                    onChange={(e) => setSelectedClientId(e.target.value)}
                    className="h-10 min-w-[240px] rounded-[8px] border border-neutral-200 bg-white px-3 text-[14px] font-medium text-neutral-900 focus:border-primary focus:outline-none"
                  >
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {deriveClientCode(client.id)} — {client.name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedClient && (
                  <button
                    type="button"
                    onClick={() => navigate(`/cab/clients/${selectedClient.id}`)}
                    className="inline-flex items-center gap-2 self-start rounded-[8px] border border-primary bg-white px-4 py-2 text-[13.5px] font-semibold text-primary transition-colors hover:bg-primary-subtle sm:self-auto"
                  >
                    <span>{t('cab.clientsPage.view', 'View client')}</span>
                    <AppIcon icon={ArrowRightIcon} size={15} className="rtl:rotate-180" />
                  </button>
                )}
              </div>

              {selectedClient && (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-[20px] font-bold text-neutral-900">{selectedClient.name}</h2>
                      <span className="rounded-full bg-[#e8edfc] px-3 py-0.5 text-[12px] font-semibold text-primary">
                        {deriveClientCode(selectedClient.id)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[13px] text-neutral-600">
                      {selectedClient.city && (
                        <span className="flex items-center gap-1.5">
                          <AppIcon icon={MapPinIcon} size={15} className="text-neutral-400" />
                          {selectedClient.city}
                        </span>
                      )}
                      {selectedClient.owner?.fullName && (
                        <span className="flex items-center gap-1.5">
                          <AppIcon icon={UserIcon} size={15} className="text-neutral-400" />
                          {selectedClient.owner.fullName}
                        </span>
                      )}
                      {selectedClient.owner?.email && (
                        <span className="flex items-center gap-1.5">
                          <AppIcon icon={MailIcon} size={15} className="text-neutral-400" />
                          {selectedClient.owner.email}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Portal Modules Grid */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {portalShortcuts.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.href)}
              className="group flex items-start justify-between gap-3 rounded-[16px] border border-[#ececec] bg-white p-5 text-start transition-all hover:border-primary/35 hover:bg-[#f8faff]"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-[#f3f6fd] text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                  <AppIcon icon={item.icon} size={22} />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-bold text-neutral-900 group-hover:text-primary">
                      {item.title}
                    </h3>
                    {item.count !== undefined && (
                      <span className="rounded-full bg-[#e8edfc] px-2 py-0.5 text-[11px] font-semibold text-primary">
                        {item.count}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">
                    {item.description}
                  </p>
                </div>
              </div>
              <AppIcon
                icon={ArrowRightIcon}
                size={16}
                className="mt-1 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary rtl:rotate-180"
              />
            </button>
          ))}
        </section>
      </div>
    </PortalLayout>
  )
}
