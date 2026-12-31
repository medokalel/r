// Run: node --test tests/company-profile-serial-number.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// The server refuses a profile without this number, so the page must ask for it.
test('the serial number is required on submit and may stay empty in a draft', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
  try {
    const { basicDataRules } = await vite.ssrLoadModule('/src/components/dashboard/companyProfile/validation.ts')
    const t = (key) => key
    assert.equal(basicDataRules(t).unifiedNumber('', {}), 'validation.required')
    assert.equal(basicDataRules(t).unifiedNumber('7001234567', {}), undefined)
    assert.equal(basicDataRules(t, { optional: true }).unifiedNumber('', {}), undefined)
  } finally {
    await vite.close()
  }
})
