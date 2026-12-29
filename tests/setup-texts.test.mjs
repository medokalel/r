// Run: node --test tests/setup-texts.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const src = new URL('../src/', import.meta.url)
const code = readdirSync(src, { recursive: true })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => readFileSync(new URL(file.replaceAll('\\', '/'), src), 'utf8'))
  .join('\n')
const used = [...new Set([...code.matchAll(/['"`]((?:ab|cab|ia|so|sa)\.setup\.[\w.]+)['"`]/g)].map((m) => m[1]))]

for (const language of ['en', 'ar']) {
  test(`every onboarding text of every organization type exists (${language})`, () => {
    const texts = JSON.parse(readFileSync(new URL(`i18n/locales/${language}.json`, src), 'utf8'))
    const has = (key) => key.split('.').reduce((at, part) => at?.[part], texts) !== undefined
    const missing = used.filter((key) => !has(key) && !has(`${key}_other`))
    assert.ok(used.length > 500)
    assert.deepEqual(missing, [])
  })
}
