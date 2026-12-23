import { exportUnifiedDocumentPdf } from '@/lib/export/exportDocument'
import { exportPdf, exportXlsx, type ExportCol } from '@/lib/export/exportTable'

export interface TableColumn<T> {
  header: string
  value: (row: T, index: number) => string | number
  width?: number
  badge?: boolean
  key?: string
}

export interface TableExportOptions {
  title?: string
  filters?: string[]
  countSummary?: string
  owner?: string
  logoUrl?: string
}

function toExportCols<T>(columns: TableColumn<T>[]): ExportCol<T>[] {
  return columns.map((column) => ({
    key: column.key,
    label: column.header,
    width: column.width,
    badge: column.badge,
    value: column.value,
  }))
}

function inferTitleFromFileBase(filename: string): string {
  const clean = filename
    .replace(/\.(csv|xlsx|pdf|html)$/i, '')
    .replace(/^icasco[-_]?/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Export'
}

/**
 * Exports all filtered table rows to a real `.xlsx` workbook via ExcelJS
 * (unified RTL/LTR support, frozen header row, auto-filter, metadata rows, zero action columns).
 */
export function downloadExcelCsv<T>(
  filename: string,
  columns: TableColumn<T>[],
  rows: T[],
  options?: TableExportOptions,
) {
  void exportXlsx(rows, toExportCols(columns), {
    title: options?.title || inferTitleFromFileBase(filename),
    fileBase: filename,
    filters: options?.filters,
    countSummary: options?.countSummary,
    owner: options?.owner,
    logoUrl: options?.logoUrl,
  })
}

/**
 * Exports all filtered table rows using the unified iCASCO Template "Table" PDF layout
 * (`public/assets/print-export.css`, platform fonts, CAB/iCASCO branding logo, 4 metadata cards).
 */
export function downloadPdfFromTable<T>(
  filename: string,
  title: string,
  columns: TableColumn<T>[],
  rows: T[],
  options?: TableExportOptions,
) {
  void exportPdf(rows, toExportCols(columns), {
    title: options?.title || title,
    fileBase: filename,
    filters: options?.filters,
    countSummary: options?.countSummary,
    owner: options?.owner,
    logoUrl: options?.logoUrl,
  })
}

export function previewTableDocument<T>(
  title: string,
  columns: TableColumn<T>[],
  rows: T[],
  options?: TableExportOptions,
) {
  downloadPdfFromTable(title, title, columns, rows, options)
}

export function printTableDocument<T>(
  title: string,
  columns: TableColumn<T>[],
  rows: T[],
  options?: TableExportOptions,
) {
  downloadPdfFromTable(title, title, columns, rows, options)
}

export function previewFieldsDocument(
  title: string,
  fields: { label: string; value: string }[],
) {
  void exportUnifiedDocumentPdf({
    fileBase: title,
    title,
    metadata: fields.slice(0, 6),
    sections:
      fields.length > 6
        ? [{ title, fields: fields.slice(6) }]
        : [],
  })
}

export function printFieldsDocument(
  title: string,
  fields: { label: string; value: string }[],
) {
  previewFieldsDocument(title, fields)
}

export function downloadFieldsDocument(
  filename: string,
  title: string,
  fields: { label: string; value: string }[],
) {
  void exportUnifiedDocumentPdf({
    fileBase: filename,
    title,
    metadata: fields.slice(0, 6),
    sections:
      fields.length > 6
        ? [{ title, fields: fields.slice(6) }]
        : [],
  })
}

export function dataUrlToBytes(dataUrl: string): Uint8Array<ArrayBuffer> {
  const base64 = dataUrl.split(',')[1] ?? ''
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return bytes
}

export function buildLandscapePdfBlob(
  pages: Uint8Array<ArrayBuffer>[],
  pxW: number,
  pxH: number,
  /** Page size in points; A4 landscape unless told otherwise (portrait certificate passes 595.28 × 841.89). */
  [pageW, pageH]: [number, number] = [841.89, 595.28],
): Blob {
  const encoder = new TextEncoder()
  const chunks: BlobPart[] = []
  const offsets: number[] = [0]
  let length = 0

  const pushStr = (str: string) => {
    const bytes = encoder.encode(str)
    chunks.push(bytes)
    length += bytes.length
  }
  const pushBytes = (bytes: Uint8Array<ArrayBuffer>) => {
    chunks.push(bytes)
    length += bytes.length
  }
  const startObj = (id: number) => {
    offsets[id] = length
    pushStr(`${id} 0 obj\n`)
  }
  const endObj = () => pushStr('\nendobj\n')

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n')

  startObj(1)
  pushStr('<< /Type /Catalog /Pages 2 0 R >>')
  endObj()

  const pageIds = pages.map((_, i) => 3 + i * 3)
  startObj(2)
  pushStr(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  )
  endObj()

  pages.forEach((jpeg, idx) => {
    const pageId = 3 + idx * 3
    const contentId = pageId + 1
    const imageId = pageId + 2

    startObj(pageId)
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    endObj()

    const streamCmd = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q`
    startObj(contentId)
    pushStr(`<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}\nendstream`)
    endObj()

    startObj(imageId)
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    )
    pushBytes(jpeg)
    pushStr('\nendstream')
    endObj()
  })

  const totalObjs = 2 + pages.length * 3
  const xrefOffset = length
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`)
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i] ?? 0).padStart(10, '0')} 00000 n \n`)
  }
  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  )

  return new Blob(chunks, { type: 'application/pdf' })
}

export function matchesSearch(
  values: Array<string | number | null | undefined>,
  query: string,
) {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return true
  return values.some((value) =>
    String(value ?? '')
      .toLowerCase()
      .includes(normalized),
  )
}
