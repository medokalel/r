import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const SRC = path.resolve(import.meta.dirname, '../src')
const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8')
const lookup = (obj, key) => key.split('.').reduce((a, k) => (a == null ? a : a[k]), obj)

test('every agreement terms text key exists in English and Arabic', () => {
  const dir = 'components/dashboard/cab/agreements'
  const files = ['pages/CabAgreementTermsPage.tsx', ...fs.readdirSync(path.join(SRC, dir)).map((f) => `${dir}/${f}`)]
  const keys = new Set(files.flatMap((f) => [...read(f).matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)].map((m) => m[1])).filter((k) => k.startsWith('cab.agreementTerms.')))
  assert.ok(keys.size > 20)
  for (const lang of ['en', 'ar']) {
    const locale = JSON.parse(read(`i18n/locales/${lang}.json`))
    const missing = [...keys].filter((k) => typeof lookup(locale, k) !== 'string' && typeof lookup(locale, k) !== 'object')
    assert.deepEqual(missing, [], `${lang} is missing keys`)
  }
})
