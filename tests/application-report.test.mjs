// Run: node --test tests/application-report.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('the client report holds every answer of the application, under its question, and the files', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
  try {
    const { applicationAnswerSections } = await vite.ssrLoadModule('/src/lib/applicationAnswers.ts')
    const { SPEC_QUESTIONS } = await vite.ssrLoadModule('/src/components/dashboard/entityData/applicationTypes.ts')
    const { default: i18n, loadBothLanguages } = await vite.ssrLoadModule('/src/i18n/index.ts')
    await loadBothLanguages()
    const text = (lang) => (key, options) => {
      if (!i18n.exists(key, { ...options, lng: lang, fallbackLng: [] })) throw new Error(`no text in ${lang}: ${key}`)
      return i18n.getFixedT(lang)(key, options)
    }
    const words = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, `answer-${key}`]))
    const app = {
      legalInfo: { ...words('organizationName website auditSiteAddress headOfficeAddress commercialRegisterNumber excludedReason city email representativeName jobTitle mobile mainActivity'), allProductionLinesIncluded: false, country: 'EG', organizationNature: 'PRIVATE' },
      operationalInfo: { ...words('fieldOfWork productsServices annualCapacity technicalSpecifications'), economicActivity: 'IAF_35, IAF_37' },
      consultantInfo: { ...words('consultantName previousCertificates designException'), usedConsultant: true, consultantCvAttached: true, consultancyMonths: 5, qualificationRating: 10, qualificationRate: 'HIGH', previousGrants: true, systemLanguage: 'AR', systemLanguages: ['AR', 'EN'], easyAccess: true, usesSubcontractors: true, safetyProcedures: true, designActivity: true, currentSystems: [{ code: 'ISO9001', name: 'ISO 9001' }] },
      declarationInfo: { ...words('certificateNameEn certificateNameAr certificateAddressEn certificateAddressAr certificateScopeEn certificateScopeAr signatoryName'), agreed: true, declarationDate: '2026-12-31T00:00:00.000Z' },
      branches: [{ ...words('branchName address workingHours weeklyHoliday activities products technicalCommunication'), employees: 41, employeesInScope: 42, shifts: 43, productionLines: 44, phase1ExpectedDate: '2027-02-03T00:00:00.000Z', integratedSystem: true, centralManagement: false }],
      certificates: [{ certificateName: 'ISO 9001', answers: SPEC_QUESTIONS.map(({ questionKey }) => ({ questionKey, answer: `answer-${questionKey}` })) }],
      documents: [
        { documentType: 'COMMERCIAL_REGISTER', originalName: 'Commercial register - new.pdf', fileSize: 2048, uploadedAt: '2026-12-31T15:49:10.000Z' },
        { documentType: 'COMMERCIAL_REGISTER', originalName: 'Commercial register - old.pdf', fileSize: 1024, uploadedAt: '2026-12-30T10:00:10.000Z' },
        { documentType: 'OTHER', originalName: 'extra.pdf' },
      ],
    }
    for (const lang of ['en', 'ar']) {
      const sections = applicationAnswerSections(app, text(lang), lang)
      const cells = sections.flatMap((section) => [section.title, ...section.table.rows.flat()]).join('\n').replace(/\u200f/g, '') // Arabic dates carry direction marks
      for (const word of JSON.stringify(app).match(/answer-[\w.]+/g)) assert.ok(cells.includes(word), `${lang}: ${word}`)
      for (const word of ['41', '42', '43', '44', 'new.pdf', 'old.pdf', 'extra.pdf', '31/12/2026', 'IAF 35 · ']) assert.ok(cells.includes(word), `${lang}: ${word}`)
      assert.ok(sections.every((section) => section.title && section.table.rows.every((row) => row.every((cell) => cell))))
      assert.ok(cells.includes(lang === 'en' ? 'Arabic, English' : 'العربية, الإنجليزية'))
      assert.ok(!cells.includes('HIGH') && !cells.includes('PRIVATE'))
    }
  } finally {
    await vite.close()
  }
})
