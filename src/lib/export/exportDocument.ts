import {
  buildUnifiedExportFileName,
  exportTimestamp,
  resolveExportBranding,
} from '@/lib/export/exportBranding'
import { printHtmlInHiddenIframe } from '@/lib/export/exportTable'

export interface DocumentFieldItem {
  label: string
  value: string | number | null | undefined
}

export interface DocumentTableColumn {
  label: string
  align?: 'start' | 'center' | 'end'
}

export interface DocumentTotalRow {
  label: string
  value: string
  grand?: boolean
}

export interface DocumentSection {
  title: string
  paragraphs?: string[]
  fields?: DocumentFieldItem[]
  kpis?: { label: string; value: string | number }[]
  table?: {
    columns: DocumentTableColumn[]
    rows: Array<Array<string | number>>
    totals?: DocumentTotalRow[]
  }
}

export interface UnifiedDocumentSpec {
  /** Screen slug for standardized filename: iCASCO_<fileBase>_<owner>_<YYYY-MM-DD> */
  fileBase: string
  /** Small eyebrow text inside the #1236A3 hero banner */
  eyebrow?: string
  /** Main document heading inside the #1236A3 hero banner */
  title: string
  /** Reference / version / date line inside the hero banner */
  heroMeta?: string
  /** Top 2x3 metadata grid cards */
  metadata: DocumentFieldItem[]
  /** Structured content sections */
  sections: DocumentSection[]
  /** Optional branding overrides (e.g. CAB name on a client quotation) */
  cabName?: string
  cabSubtitle?: string
  logoUrl?: string
  owner?: string
  lang?: 'ar' | 'en'
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"]/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!,
  )
}

function cleanVal(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const s = String(value).trim()
  return s || '—'
}

/**
 * Renders and exports/prints a document using the unified iCASCO Template "Document"
 * (CAB branding header, #1236A3 hero banner, metadata grid cards, structured sections & totals).
 */
export async function exportUnifiedDocumentPdf(spec: UnifiedDocumentSpec): Promise<void> {
  const branding = await resolveExportBranding({
    lang: spec.lang,
    owner: spec.owner,
    logoUrl: spec.logoUrl,
    cabName: spec.cabName,
    cabSubtitle: spec.cabSubtitle,
  })
  const lang = branding.lang
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  const pdfTitle = buildUnifiedExportFileName(
    spec.fileBase,
    branding.ownerFileLabel,
    'pdf',
  ).replace(/\.pdf$/i, '')
  const fallbackLogo = `${window.location.origin}/icasco-logo.png`

  const metaCards = spec.metadata
    .map(
      (item) =>
        `<div class="doc-meta-card"><b>${esc(item.label)}</b><span>${esc(cleanVal(item.value))}</span></div>`,
    )
    .join('')

  const sectionsHtml = spec.sections
    .map((section) => {
      const paragraphs = (section.paragraphs ?? [])
        .filter((p) => p && p.trim())
        .map((p) => `<p>${esc(p)}</p>`)
        .join('')

      const fields =
        section.fields && section.fields.length > 0
          ? `<div class="doc-kv-grid">${section.fields
              .map(
                (f) =>
                  `<div class="doc-meta-card"><b>${esc(f.label)}</b><span>${esc(cleanVal(f.value))}</span></div>`,
              )
              .join('')}</div>`
          : ''

      const kpis =
        section.kpis && section.kpis.length > 0
          ? `<div class="doc-kpis">${section.kpis
              .map(
                (k) =>
                  `<div class="doc-kpi"><strong>${esc(k.value)}</strong><span>${esc(k.label)}</span></div>`,
              )
              .join('')}</div>`
          : ''

      const table = section.table
        ? `<table class="export-table">
            <thead>
              <tr>
                ${section.table.columns
                  .map(
                    (c) =>
                      `<th style="text-align:${c.align === 'end' ? 'end' : c.align === 'center' ? 'center' : 'start'}">${esc(c.label)}</th>`,
                  )
                  .join('')}
              </tr>
            </thead>
            <tbody>
              ${section.table.rows
                .map(
                  (row) =>
                    `<tr>${row
                      .map((cell, idx) => {
                        const align = section.table?.columns[idx]?.align
                        const style =
                          align === 'end'
                            ? 'text-align:end'
                            : align === 'center'
                              ? 'text-align:center'
                              : 'text-align:start'
                        return `<td style="${style}">${esc(cell)}</td>`
                      })
                      .join('')}</tr>`,
                )
                .join('')}
            </tbody>
          </table>
          ${
            section.table.totals && section.table.totals.length > 0
              ? `<div class="doc-totals">
                  ${section.table.totals
                    .map(
                      (tot) =>
                        `<div class="doc-totals-row${tot.grand ? ' grand' : ''}">
                          <span>${esc(tot.label)}</span>
                          <span>${esc(tot.value)}</span>
                        </div>`,
                    )
                    .join('')}
                </div>`
              : ''
          }`
        : ''

      return `<section class="doc-section">
        <h2>${esc(section.title)}</h2>
        ${paragraphs}${fields}${kpis}${table}
      </section>`
    })
    .join('')

  const footerLeft =
    lang === 'ar'
      ? `صادر من iCASCO · ${exportTimestamp('ar')}`
      : `Issued via iCASCO · ${exportTimestamp('en')}`
  const footerRight =
    lang === 'ar' ? `صدّره: ${branding.exportedBy}` : `Exported by: ${branding.exportedBy}`

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${esc(pdfTitle)}</title>
  <link rel="stylesheet" href="${window.location.origin}/assets/fonts.css" />
  <link rel="stylesheet" href="${window.location.origin}/assets/print-export.css" />
</head>
<body class="doc-portrait">
  <div class="doc-brand-header">
    <img src="${esc(branding.logoUrl)}" alt="Logo" onerror="this.onerror=null;this.src='${esc(fallbackLogo)}';" />
    <div class="doc-brand-info">
      <p class="cab-name">${esc(branding.cabName)}</p>
      ${branding.cabSubtitle ? `<p class="cab-sub">${esc(branding.cabSubtitle)}</p>` : ''}
    </div>
  </div>

  <section class="doc-hero">
    ${spec.eyebrow ? `<p class="eyebrow">${esc(spec.eyebrow)}</p>` : ''}
    <h1>${esc(spec.title)}</h1>
    ${spec.heroMeta ? `<p class="hero-meta">${esc(spec.heroMeta)}</p>` : ''}
  </section>

  ${metaCards ? `<section class="doc-meta-grid">${metaCards}</section>` : ''}

  ${sectionsHtml}

  <footer class="export-footer">
    <span>${esc(footerLeft)}</span>
    <span>${esc(footerRight)}</span>
  </footer>
</body>
</html>`

  printHtmlInHiddenIframe(html)
}
