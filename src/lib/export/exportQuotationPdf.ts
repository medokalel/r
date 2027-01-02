import type { Quotation } from '@/lib/api/cabQuotationApi'
import { formatQuotationDate, formatQuotationMoney } from '@/lib/clientQuotationFormat'
import { exportUnifiedDocumentPdf, type DocumentTotalRow } from '@/lib/export/exportDocument'
import { cabSubtitleOf, defaultIcascoLogoUrl } from '@/lib/export/exportBranding'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'
import { askPdfLanguage } from '@/lib/pdfLanguage'

export interface ExportQuotationOptions {
  quotation: Quotation
  reference?: string
  applicationNumber?: string
  clientName?: string
  cabName?: string
  /** Text key of the status; defaults to the quotation's own status. */
  statusKey?: string
  issuedOn?: string | null
  /** True when exporting from the Audit Client portal (hides CAB-only internal discount % breakdown if stripped). */
  isClientView?: boolean
}

export async function exportQuotationPdf(opts: ExportQuotationOptions): Promise<void> {
  const pdf = await askPdfLanguage()
  if (!pdf) return
  const { t, lang } = pdf
  const { quotation, isClientView } = opts
  const isAr = lang === 'ar'
  const currency = quotation.currency || 'USD'
  const money = (v: string | number) => formatQuotationMoney(v, currency, lang)
  const fmtDate = (iso: string | null | undefined) => formatQuotationDate(iso, lang)

  const version = quotation.version ?? 1
  const ref =
    opts.reference ||
    quotation.quotationNumber ||
    `QT-${quotation.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`
  const appNo =
    opts.applicationNumber ||
    quotation.applicationNumber ||
    quotation.applicationId.slice(0, 8).toUpperCase()
  const clientName = opts.clientName || quotation.clientName || '—'
  const cabName = opts.cabName || quotation.cabName || 'iCASCO'
  const statusText = t(opts.statusKey ?? `cab.quotationFlow.status.${quotation.status}`, quotation.status)
  const cleanStandards = quotation.standardCodesUsed.map((code) => code.replace(/_/g, ' '))

  // Build line items matching QuotationProgrammeCards 100% (handling combined Stage 1 + Stage 2 initial audit)
  const tableRows: Array<Array<string | number>> = []

  for (const code of quotation.standardCodesUsed) {
    const stdLabel = code.replace(/_/g, ' ')
    const events = quotation.events.filter((e) => e.standardCode === code)
    const breakdown = quotation.standardBreakdown?.find((row) => row.standardCode === code)
    const initialEvents = events.filter((e) => e.auditEventType === 'STAGE_1' || e.auditEventType === 'STAGE_2')
    const initialFee =
      breakdown?.initialAuditFee ??
      (quotation.standardCodesUsed.length === 1 ? quotation.initialAuditFee : null)
    const initialDays =
      breakdown?.initialAuditDays ??
      (quotation.standardCodesUsed.length === 1 ? quotation.initialAuditDays : null)
    const combinedInitial =
      Number(initialDays) > 0 &&
      initialEvents.length > 0 &&
      initialEvents.every((e) => Number(e.auditDays) === 0 && Number(e.auditFee) === 0)

    if (combinedInitial) {
      const rate = breakdown?.dailyRate ?? initialEvents[0]?.dailyRate ?? quotation.dailyRate
      tableRows.push([
        `${stdLabel} — ${t('cab.quotationFlow.initialCertification')} (${t('cab.quotationFlow.combinedStages')})`,
        Number(initialDays),
        money(rate),
        money(initialFee ?? 0),
      ])
    } else {
      for (const ev of initialEvents) {
        tableRows.push([
          `${stdLabel} — ${t(`cab.quotationFlow.event.${ev.auditEventType}`)}`,
          Number(ev.auditDays),
          money(ev.dailyRate),
          money(ev.auditFee),
        ])
      }
    }

    const cycleEvents = events.filter(
      (e) =>
        e.auditEventType === 'SURVEILLANCE_1' ||
        e.auditEventType === 'SURVEILLANCE_2' ||
        e.auditEventType === 'RECERTIFICATION',
    )
    for (const ev of cycleEvents) {
      tableRows.push([
        `${stdLabel} — ${t(`cab.quotationFlow.event.${ev.auditEventType}`)}`,
        Number(ev.auditDays),
        money(ev.dailyRate),
        money(ev.auditFee),
      ])
    }
  }

  // Fallback if events array is empty on a summary-only record
  if (tableRows.length === 0 && Number(quotation.totalAuditFee) > 0) {
    tableRows.push([
      `${cleanStandards.join(', ') || (isAr ? 'رسوم التدقيق' : 'Audit fees')}`,
      Number(quotation.totalAuditDays),
      money(quotation.dailyRate),
      money(quotation.totalAuditFee),
    ])
  }

  // Travel & additional charges
  if (Number(quotation.travelExpenses) > 0) {
    tableRows.push([
      t('cab.quotationEditor.travelExpenses'),
      1,
      money(quotation.travelExpenses),
      money(quotation.travelExpenses),
    ])
  }
  for (const item of quotation.additionalItems ?? []) {
    tableRows.push([item.name, 1, money(item.cost), money(item.cost)])
  }

  const rawSubtotal =
    Number(quotation.totalAuditFee) +
    Number(quotation.travelExpenses) +
    (quotation.additionalItems ?? []).reduce((sum, item) => sum + Number(item.cost), 0)
  const discountPct = Number(quotation.discountPercent ?? 0)
  const discountAmt = Number(quotation.discountAmount ?? 0)
  const subtotalAfterDiscount =
    discountAmt > 0
      ? Math.max(0, rawSubtotal - discountAmt)
      : Number(quotation.totalAmount) - Number(quotation.taxAmount)
  const taxPct = Math.round(Number(quotation.taxRate) * 10000) / 100

  const totals: DocumentTotalRow[] = []
  if (isClientView && quotation.hasDiscount) {
    if (Number(quotation.totalBeforeDiscount ?? 0) > 0) {
      totals.push({
        label: t('cab.quotationDiscount.totalBefore'),
        value: money(quotation.totalBeforeDiscount ?? 0),
      })
    }
    totals.push({
      label: isAr ? 'الإجمالي قبل الضريبة' : 'Subtotal (Excluding Tax)',
      value: money(subtotalAfterDiscount),
    })
    totals.push({
      label: `${t('cab.quotationEditor.taxes')} (${taxPct}%)`,
      value: money(quotation.taxAmount),
    })
    totals.push({
      label: isAr ? 'الإجمالي شامل الضريبة' : 'Total (Including Tax)',
      value: money(quotation.totalAmount),
      grand: true,
    })
  } else {
    totals.push({
      label: isAr ? 'الإجمالي قبل الضريبة' : 'Subtotal (Excluding Tax)',
      value: money(rawSubtotal),
    })
    if (discountAmt > 0 || discountPct > 0) {
      totals.push({
        label: isAr ? `الخصم (${discountPct}%)` : `Discount (${discountPct}%)`,
        value: `- ${money(discountAmt || rawSubtotal - subtotalAfterDiscount)}`,
      })
      totals.push({
        label: isAr ? 'الصافي قبل الضريبة' : 'Net Subtotal (Excluding Tax)',
        value: money(subtotalAfterDiscount),
      })
    }
    totals.push({
      label: `${t('cab.quotationEditor.taxes')} (${taxPct}%)`,
      value: money(quotation.taxAmount),
    })
    totals.push({
      label: isAr ? 'الإجمالي شامل الضريبة' : 'Total (Including Tax)',
      value: money(quotation.totalAmount),
      grand: true,
    })
  }

  await exportUnifiedDocumentPdf({
    lang,
    fileBase: `quotation_${ref}`,
    eyebrow: isAr ? 'عرض سعر منح الشهادة' : 'Certification Quotation',
    title: `${isAr ? 'عرض السعر' : 'Quotation'} ${ref}`,
    heroMeta: `v${version} · ${statusText} · ${fmtDate(opts.issuedOn ?? quotation.createdAt)}`,
    cabName,
    // a client prints the offer of the CAB, so it carries the CAB's logo and address, never the client's own
    ...(isClientView && {
      logoUrl: resolvePublicAssetUrl(quotation.cab?.logoUrl) || defaultIcascoLogoUrl(),
      cabSubtitle: cabSubtitleOf(quotation.cab, lang),
    }),
    metadata: [
      { label: isAr ? 'عميل التدقيق' : 'Audit Client', value: clientName },
      { label: isAr ? 'رقم الطلب' : 'Application No.', value: appNo },
      { label: isAr ? 'جهة منح الشهادات' : 'Certification Body', value: cabName },
      { label: isAr ? 'المعايير' : 'Standards', value: cleanStandards.join(', ') || '—' },
      { label: t('cab.quotationFlow.startDate', 'Start Date'), value: fmtDate(quotation.startDate) },
      { label: t('cab.quotationFlow.offerEnd', 'Valid Until'), value: fmtDate(quotation.offerEndDate) },
    ],
    sections: [
      {
        title: isAr ? 'تفاصيل الرسوم وبرنامج التدقيق' : 'Programme & Fee Breakdown',
        table: {
          columns: [
            { label: t('cab.applications.quotation.breakdown.columns.description', 'Description') },
            { label: isAr ? 'الأيام / الكمية' : 'Days / Qty', align: 'center' },
            { label: `${t('cab.quotationEditor.dailyRate', 'Rate')} (${currency})`, align: 'end' },
            { label: `${t('cab.quotationEditor.amount', 'Amount')} (${currency})`, align: 'end' },
          ],
          rows: tableRows,
          totals,
        },
      },
      ...(quotation.notes
        ? [
            {
              title: t('cab.quotationFlow.notes', 'Notes'),
              paragraphs: [quotation.notes],
            },
          ]
        : []),
    ],
  })
}
