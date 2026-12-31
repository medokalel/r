// Run: node --test tests/pdf-language.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const SRC = new URL('../src/', import.meta.url)

function load() {
  const exports = {}
  const source = readFileSync(new URL('lib/pdfLanguage.ts', SRC), 'utf8')
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, {
    exports, setTimeout, Promise, Set,
    require: () => ({ __esModule: true, loadBothLanguages: async () => {}, default: { getFixedT: (lang) => (key) => `${lang}:${key}` } }),
  })
  return exports
}

test('the picked language comes back with its own texts, and closing the question gives nothing', async () => {
  const lib = load()
  const picked = lib.askPdfLanguage()
  assert.equal(lib.isAskingPdfLanguage(), true)
  lib.answerPdfLanguage('ar')
  const pdf = await picked
  assert.equal(pdf.lang, 'ar')
  assert.equal(pdf.t('x'), 'ar:x')
  assert.equal(lib.isAskingPdfLanguage(), false)

  const closed = lib.askPdfLanguage()
  lib.answerPdfLanguage(null)
  assert.equal(await closed, null)
})

test('a second question closes the first one', async () => {
  const lib = load()
  const first = lib.askPdfLanguage()
  const second = lib.askPdfLanguage()
  lib.answerPdfLanguage('en')
  assert.equal(await first, null)
  assert.equal((await second).lang, 'en')
})

test('no page takes the language of a PDF from the site', () => {
  for (const file of readdirSync(SRC, { recursive: true }).filter((name) => /\.tsx?$/.test(name))) {
    const source = readFileSync(new URL(file.replaceAll('\\', '/'), SRC), 'utf8')
    for (const call of source.matchAll(/\b(downloadAuditReportPdf|downloadAgreementPdf|downloadInvoicePdf|downloadSubscriptionInvoicePdf)\(([^)]*)\)/g))
      assert.doesNotMatch(call[2], /i18n|docLang/, `${file}: ${call[0]}`)
  }
})
