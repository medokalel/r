import {
  buildUnifiedExportFileName,
  exportTimestamp,
  resolveExportBranding,
} from '@/lib/export/exportBranding'

export interface ExportCol<T> {
  key?: keyof T | string
  label: string
  width?: number
  value?: (row: T, index: number) => string | number
  badge?: boolean
}

export interface ExportMeta {
  /** Localized screen title, e.g. «المهام المطلوبة الآن» */
  title: string
  /** Optional owner override; resolved automatically from session/profile when omitted */
  owner?: string
  /** Optional exporter override; resolved automatically from session when omitted */
  exportedBy?: string
  /** Active filter descriptions; defaults to localized "All records" */
  filters?: string[]
  /** Language override ('ar' | 'en'); defaults to active i18n language */
  lang?: 'ar' | 'en'
  /** Branding logo override; defaults to CAB logo or iCASCO logo */
  logoUrl?: string
  /** Screen slug for filename: iCASCO_<fileBase>_<owner>_<YYYY-MM-DD> */
  fileBase: string
  /** Optional summary suffix appended to record count, e.g. "1 · معلق: 1" */
  countSummary?: string
}

const ACTION_HEADERS = new Set([
  'actions',
  'action',
  'الإجراءات',
  'الاجراءات',
  'إجراء',
  'اجراء',
  '#',
])

const STATUS_HEADERS = new Set([
  'status',
  'state',
  'الحالة',
  'حالة الطلب',
  'حالة الدفع',
  'payment',
  'payment status',
])

/** Never allow an Actions/Procedures column into any exported PDF or Excel file. */
export function stripActionColumns<T>(cols: ExportCol<T>[]): ExportCol<T>[] {
  return cols.filter((col) => {
    const keyNorm = String(col.key ?? '').trim().toLowerCase()
    const labelNorm = col.label.trim().toLowerCase()
    return !ACTION_HEADERS.has(keyNorm) && !ACTION_HEADERS.has(labelNorm)
  })
}

function isBadgeColumn<T>(col: ExportCol<T>): boolean {
  if (typeof col.badge === 'boolean') return col.badge
  const labelNorm = col.label.trim().toLowerCase()
  const keyNorm = String(col.key ?? '').trim().toLowerCase()
  return STATUS_HEADERS.has(labelNorm) || STATUS_HEADERS.has(keyNorm)
}

function readCell<T>(col: ExportCol<T>, row: T, index: number): string | number {
  const raw = col.value
    ? col.value(row, index)
    : ((row as Record<string, unknown>)?.[String(col.key ?? '')] as string | number | null | undefined)
  if (raw === null || raw === undefined || raw === '') return '—'
  if (typeof raw === 'number') return raw
  // Clean raw standard enum tokens like ISO_14001 -> ISO 14001 if passed directly
  return String(raw).replace(/\b(ISO|IEC|PAS|TS)_(\d{3,5})\b/g, '$1 $2')
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"]/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!,
  )
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const LABELS = {
  ar: {
    owner: 'الجهة / البوابة',
    exportedAt: 'تاريخ التصدير',
    exportedBy: 'صدّره',
    filters: 'الفلاتر',
    allFilters: 'جميع السجلات',
    recordCount: 'عدد السجلات',
    footerLeft: 'صادر من iCASCO · للاستخدام الداخلي',
    excelFooter: '&Lصادر من iCASCO&Rصفحة &P من &N',
  },
  en: {
    owner: 'Organization / Portal',
    exportedAt: 'Exported on',
    exportedBy: 'Exported by',
    filters: 'Filters',
    allFilters: 'All records',
    recordCount: 'Total records',
    footerLeft: 'Issued via iCASCO · Internal use',
    excelFooter: '&LIssued via iCASCO&RPage &P of &N',
  },
} as const

/**
 * Exports ALL filtered rows to a real `.xlsx` workbook (RTL in Arabic, frozen header row,
 * auto-filter, metadata header block, zero action columns).
 */
export async function exportXlsx<T>(
  rows: T[],
  rawCols: ExportCol<T>[],
  meta: ExportMeta,
): Promise<void> {
  const branding = await resolveExportBranding({
    lang: meta.lang,
    owner: meta.owner,
    logoUrl: meta.logoUrl,
  })
  const lang = branding.lang
  const L = LABELS[lang]
  const cols = stripActionColumns(rawCols)
  const ExcelJSImport = await import('exceljs')
  const ExcelJS = ExcelJSImport.default ?? ExcelJSImport

  const wb = new ExcelJS.Workbook()
  wb.creator = 'iCASCO'
  wb.created = new Date()

  const sheetTitle = (meta.title.replace(/[\\/*?:[\]]+/g, ' ').trim() || 'Export').slice(0, 31)
  const ws = wb.addWorksheet(sheetTitle, {
    views: [
      {
        rightToLeft: lang === 'ar',
        state: 'frozen',
        ySplit: 7,
        showGridLines: false,
      },
    ],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  })

  const fontName = lang === 'ar' ? 'Cairo' : 'Montserrat'
  const filtersText =
    meta.filters && meta.filters.filter(Boolean).length > 0
      ? meta.filters.filter(Boolean).join(' · ')
      : L.allFilters
  const countText = meta.countSummary || String(rows.length)

  // Title Row (Row 1)
  ws.getCell('A1').value = meta.title
  ws.getCell('A1').font = { name: fontName, size: 16, bold: true, color: { argb: 'FF1236A3' } }
  ws.getRow(1).height = 26

  // Metadata Rows (Rows 2..6)
  const metaEntries: [string, string][] = [
    [L.owner, meta.owner ?? branding.owner],
    [L.exportedAt, exportTimestamp(lang)],
    [L.exportedBy, meta.exportedBy ?? branding.exportedBy],
    [L.filters, filtersText],
    [L.recordCount, countText],
  ]

  metaEntries.forEach(([k, v], idx) => {
    const r = ws.getRow(2 + idx)
    r.height = 19
    const keyCell = r.getCell(1)
    const valCell = r.getCell(2)
    keyCell.value = k
    keyCell.font = { name: fontName, size: 10, bold: true, color: { argb: 'FF5B6472' } }
    valCell.value = v
    valCell.font = { name: fontName, size: 10, color: { argb: 'FF1B2433' } }
  })

  // Table Header Row (Row 7): '#' + columns
  const allCols: ExportCol<T>[] = [
    { key: '__index', label: '#', width: 8, value: (_row, idx) => idx + 1 },
    ...cols,
  ]

  const headRow = ws.getRow(7)
  headRow.height = 26
  allCols.forEach((col, i) => {
    const cell = headRow.getCell(i + 1)
    cell.value = col.label
    cell.font = { name: fontName, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1236A3' } }
    cell.alignment = {
      vertical: 'middle',
      horizontal: i === 0 ? 'center' : lang === 'ar' ? 'right' : 'left',
      wrapText: true,
    }
    ws.getColumn(i + 1).width = col.width ?? (i === 0 ? 8 : 24)
  })

  // Data Rows (Row 8+)
  rows.forEach((row, rIdx) => {
    const dataRow = ws.addRow(allCols.map((col) => readCell(col, row, rIdx)))
    dataRow.height = 22
    const isEven = rIdx % 2 === 1
    allCols.forEach((_col, cIdx) => {
      const c = dataRow.getCell(cIdx + 1)
      c.font = { name: fontName, size: 10, color: { argb: 'FF1B2433' } }
      if (isEven) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFBFD' } }
      }
      c.border = {
        bottom: { style: 'thin', color: { argb: 'FFECECEC' } },
      }
      c.alignment = {
        vertical: 'middle',
        horizontal: cIdx === 0 ? 'center' : lang === 'ar' ? 'right' : 'left',
        wrapText: true,
      }
    })
  })

  ws.autoFilter = {
    from: { row: 7, column: 1 },
    to: { row: 7, column: allCols.length },
  }
  ws.headerFooter.oddFooter = L.excelFooter

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  triggerBlobDownload(
    blob,
    buildUnifiedExportFileName(meta.fileBase, branding.ownerFileLabel, 'xlsx'),
  )
}

/**
 * Exports ALL filtered rows using the unified Template "Table" print-to-PDF layout
 * (`public/assets/print-export.css` + platform fonts `Montserrat` & `ICASCO Arabic`, RTL/LTR aware).
 */
export async function exportPdf<T>(
  rows: T[],
  rawCols: ExportCol<T>[],
  meta: ExportMeta,
): Promise<void> {
  const branding = await resolveExportBranding({
    lang: meta.lang,
    owner: meta.owner,
    logoUrl: meta.logoUrl,
  })
  const lang = branding.lang
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  const L = LABELS[lang]
  const cols = stripActionColumns(rawCols)
  const filtersText =
    meta.filters && meta.filters.filter(Boolean).length > 0
      ? meta.filters.filter(Boolean).join(' · ')
      : L.allFilters
  const countText = meta.countSummary || String(rows.length)
  const pdfTitle = buildUnifiedExportFileName(
    meta.fileBase,
    branding.ownerFileLabel,
    'pdf',
  ).replace(/\.pdf$/i, '')

  const bodyRows = rows
    .map((row, idx) => {
      const tds = cols
        .map((col) => {
          const val = esc(readCell(col, row, idx))
          return `<td>${isBadgeColumn(col) && val !== '—' ? `<span class="badge">${val}</span>` : val}</td>`
        })
        .join('')
      return `<tr><td class="n">${idx + 1}</td>${tds}</tr>`
    })
    .join('')

  const fallbackLogo = `${window.location.origin}/icasco-logo.png`
  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${esc(pdfTitle)}</title>
  <link rel="stylesheet" href="${window.location.origin}/assets/fonts.css" />
  <link rel="stylesheet" href="${window.location.origin}/assets/print-export.css" />
</head>
<body>
  <header class="export-header">
    <div>
      <h1>${esc(meta.title)}</h1>
      <p>${esc(meta.owner ?? branding.owner)}</p>
    </div>
    <img src="${esc(branding.logoUrl)}" alt="Logo" onerror="this.onerror=null;this.src='${esc(fallbackLogo)}';" />
  </header>

  <section class="meta">
    <div><b>${esc(L.exportedAt)}</b>${esc(exportTimestamp(lang))}</div>
    <div><b>${esc(L.exportedBy)}</b>${esc(meta.exportedBy ?? branding.exportedBy)}</div>
    <div><b>${esc(L.filters)}</b>${esc(filtersText)}</div>
    <div><b>${esc(L.recordCount)}</b>${esc(countText)}</div>
  </section>

  <table class="export-table">
    <thead>
      <tr>
        <th class="n">#</th>
        ${cols.map((col) => `<th>${esc(col.label)}</th>`).join('')}
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
    </tbody>
  </table>

  <footer class="export-footer">
    <span>${esc(L.footerLeft)}</span>
    <span>${esc(branding.cabName)}</span>
  </footer>
</body>
</html>`

  printHtmlInHiddenIframe(html)
}

export function printHtmlInHiddenIframe(html: string) {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText =
    'position:fixed;left:-10000px;top:0;width:820px;height:1160px;opacity:0;pointer-events:none;border:0;'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument
  const win = iframe.contentWindow
  if (!doc || !win) {
    iframe.remove()
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  const waitForImages = () => {
    const imgs = Array.from(doc.images)
    return Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true })
              img.addEventListener('error', () => resolve(), { once: true })
            }),
      ),
    )
  }

  const waitForStyles = () => {
    const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[]
    return Promise.all(
      links.map((link) =>
        link.sheet
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              link.addEventListener('load', () => resolve(), { once: true })
              link.addEventListener('error', () => resolve(), { once: true })
            }),
      ),
    )
  }

  const waitForFonts = async () => {
    if (!doc.fonts) return
    const specs = [
      '300 10pt Montserrat',
      '400 10pt Montserrat',
      '500 10pt Montserrat',
      '600 10pt Montserrat',
      '700 16pt Montserrat',
      '400 10pt "ICASCO Arabic"',
      '600 10pt "ICASCO Arabic"',
      '700 16pt "ICASCO Arabic"',
    ]
    await Promise.all(specs.map((spec) => doc.fonts.load(spec).catch(() => [])))
    await doc.fonts.ready.catch(() => undefined)
  }

  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    iframe.remove()
  }

  let printed = false
  const runPrint = () => {
    if (printed) return
    printed = true
    win.addEventListener('afterprint', cleanup, { once: true })
    window.setTimeout(cleanup, 60_000)
    try {
      win.focus()
      win.print()
    } catch {
      cleanup()
    }
  }

  // Safety timeout in case a font or stylesheet takes longer than 3s
  const fallbackTimer = window.setTimeout(runPrint, 3000)

  ;(async () => {
    await waitForStyles()
    await Promise.all([waitForFonts(), waitForImages()])
  })()
    .then(() => {
      window.clearTimeout(fallbackTimer)
      win.requestAnimationFrame(() => {
        win.requestAnimationFrame(() => {
          window.setTimeout(runPrint, 60)
        })
      })
    })
    .catch(() => {
      window.clearTimeout(fallbackTimer)
      runPrint()
    })
}
