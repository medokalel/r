// Run: node --test tests/profile-documents-in-application.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('an application starts with the files already uploaded to the company profile', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
  try {
    const { withProfileDocuments } = await vite.ssrLoadModule('/src/components/dashboard/entityData/applicationMappers.ts')
    const { EMPTY_APPLICATION_FORM } = await vite.ssrLoadModule('/src/components/dashboard/entityData/applicationTypes.ts')
    const file = (documentType) => ({ id: documentType, documentType, originalName: `${documentType}.pdf`, fileName: 'key.pdf', fileUrl: `https://x.test/${documentType}.pdf`, fileSize: 5 })
    const profile = ['COMMERCIAL_REGISTER', 'NATIONAL_ADDRESS_CERTIFICATE', 'TAX_CARD', 'ACTIVITY_LICENSE'].map(file)

    const saudi = withProfileDocuments({ ...EMPTY_APPLICATION_FORM, country: 'SA' }, profile)
    assert.deepEqual(saudi.documents.map((doc) => [doc.slotId, doc.documentType, doc.originalName]), [
      ['commercialRegister', 'COMMERCIAL_REGISTER', 'Commercial register - COMMERCIAL_REGISTER.pdf'],
      ['nationalAddress', 'OTHER', 'National address - NATIONAL_ADDRESS_CERTIFICATE.pdf'],
    ])
    assert.equal(saudi.commercialRegisterFile, profile[0].fileUrl)
    // removing it from the application must not delete the profile's file on the server
    assert.ok(saudi.documents.every((doc) => doc.fileName === ''))
    // what the application already holds stays, and nothing is added twice
    assert.equal(withProfileDocuments(saudi, profile), saudi)
    // only Saudi applications ask for the national address
    assert.deepEqual(withProfileDocuments({ ...EMPTY_APPLICATION_FORM, country: 'EG' }, profile).documents.map((doc) => doc.slotId), ['commercialRegister'])
    assert.equal(withProfileDocuments(EMPTY_APPLICATION_FORM, null), EMPTY_APPLICATION_FORM)
  } finally {
    await vite.close()
  }
})
