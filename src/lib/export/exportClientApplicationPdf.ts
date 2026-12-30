import { APPLICATION_STATUS_LABEL_KEYS } from '@/lib/applicationStatus'
import { getApplication } from '@/lib/api/certificationApplicationApi'
import { exportUnifiedDocumentPdf } from '@/lib/export/exportDocument'
import { localizedCountry } from '@/lib/countries'
import { askPdfLanguage } from '@/lib/pdfLanguage'

export async function exportClientApplicationPdf(applicationId: string): Promise<void> {
  const pdf = await askPdfLanguage()
  if (!pdf) return
  const { t, lang } = pdf
  const app = await getApplication(applicationId)
  const isAr = lang === 'ar'
  const orderNo = app.orderNumber || app.id.slice(0, 8).toUpperCase()
  const statusKey =
    APPLICATION_STATUS_LABEL_KEYS[app.status as keyof typeof APPLICATION_STATUS_LABEL_KEYS] ?? 'submitted'
  const statusText = t(`cab.applicationRegister.status.${statusKey}`, app.status)

  const fmtDate = (iso?: string | null) => {
    if (!iso) return '—'
    const d = new Date(iso)
    return Number.isNaN(d.getTime())
      ? iso
      : new Intl.DateTimeFormat(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        }).format(d)
  }

  const legal = app.legalInfo ?? {}
  const op = app.operationalInfo ?? {}
  const decl = app.declarationInfo ?? {}
  const standards = (app.certificates ?? [])
    .map((c) => (c.certificateName || c.certificateCode || '').replace(/_/g, ' '))
    .filter(Boolean)

  const requestTypeLabel =
    legal.requestType === 'RENEWAL'
      ? isAr
        ? 'تجديد شهادة'
        : 'Renewal'
      : isAr
        ? 'منح شهادة جديدة'
        : 'Initial Certification'

  const branches = app.branches ?? []

  await exportUnifiedDocumentPdf({
    lang,
    fileBase: `application_${orderNo}`,
    eyebrow: isAr ? 'نسخة طلب منح الشهادة' : 'Submitted Certification Application',
    title: `${isAr ? 'طلب منح الشهادة' : 'Certification Application'} — ${orderNo}`,
    heroMeta: `${statusText} · ${fmtDate(app.submittedAt || app.createdAt)}`,
    metadata: [
      {
        label: isAr ? 'اسم المنظمة' : 'Organization Name',
        value: legal.organizationName || decl.certificateNameAr || decl.certificateNameEn || '—',
      },
      { label: isAr ? 'رقم الطلب' : 'Order Number', value: orderNo },
      { label: isAr ? 'نوع الطلب' : 'Request Type', value: requestTypeLabel },
      { label: isAr ? 'المعايير المطلوبة' : 'Standards', value: standards.join(', ') || '—' },
      {
        label: isAr ? 'السجل التجاري' : 'Commercial Register',
        value: legal.commercialRegisterNumber || '—',
      },
      {
        label: isAr ? 'تاريخ التقديم' : 'Submitted Date',
        value: fmtDate(app.submittedAt || app.createdAt),
      },
    ],
    sections: [
      {
        title: isAr ? 'بيانات الكيان القانوني والتواصل' : 'Legal Identity & Contact Details',
        fields: [
          {
            label: isAr ? 'ممثل المنظمة' : 'Authorized Representative',
            value: [legal.representativeName, legal.jobTitle].filter(Boolean).join(' — ') || '—',
          },
          { label: isAr ? 'البريد الإلكتروني' : 'Email', value: legal.email || '—' },
          { label: isAr ? 'رقم الجوال' : 'Mobile', value: legal.mobile || '—' },
          {
            label: isAr ? 'الدولة / المدينة' : 'Country / City',
            value: [legal.country && localizedCountry(legal.country, lang), legal.city].filter(Boolean).join(' · ') || '—',
          },
          {
            label: isAr ? 'عنوان المقر الرئيسي' : 'Head Office Address',
            value: legal.headOfficeAddress || legal.auditSiteAddress || '—',
          },
          { label: isAr ? 'النشاط الرئيسي' : 'Main Activity', value: legal.mainActivity || '—' },
        ],
      },
      {
        title: isAr ? 'نطاق الشهادة والبيانات التشغيلية' : 'Certification Scope & Operations',
        fields: [
          {
            label: isAr ? 'الاسم على الشهادة (EN)' : 'Certificate Name (EN)',
            value: decl.certificateNameEn || legal.organizationName || '—',
          },
          {
            label: isAr ? 'الاسم على الشهادة (AR)' : 'Certificate Name (AR)',
            value: decl.certificateNameAr || legal.organizationName || '—',
          },
          { label: isAr ? 'مجال العمل' : 'Field of Work', value: op.fieldOfWork || '—' },
          {
            label: isAr ? 'المنتجات والخدمات' : 'Products & Services',
            value: op.productsServices || '—',
          },
        ],
        paragraphs: [
          (isAr ? decl.certificateScopeAr : decl.certificateScopeEn) || decl.certificateScopeAr || decl.certificateScopeEn || '',
        ].filter(Boolean),
      },
      ...(branches.length > 0
        ? [
            {
              title: isAr ? `الفروع والمواقع (${branches.length})` : `Branches & Sites (${branches.length})`,
              table: {
                columns: [
                  { label: isAr ? 'اسم الفرع' : 'Branch Name' },
                  { label: isAr ? 'العنوان' : 'Address' },
                  { label: isAr ? 'عدد الموظفين' : 'Employees', align: 'center' as const },
                ],
                rows: branches.map((b) => [
                  b.branchName || '—',
                  b.address || '—',
                  b.employees ?? b.employeesInScope ?? '—',
                ]),
              },
            },
          ]
        : []),
    ],
  })
}
