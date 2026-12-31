/** What the removed "Fill data" button wrote. Old applications hold its placeholder, which is still shown as these words. */
const SAMPLE_SPEC_TEXT: Record<string, string> = {
  'iso9001.productsServicesScope': 'Packaged food products, processing, and distribution',
  'iso9001.outsourcedProcessesList': 'Laboratory testing and waste collection',
  'iso9001.notApplicableDetails': 'Clause 8.3 Design and development is excluded; products are manufactured to customer specifications',
  'iso9001.certifyingBody': 'CASCO Certification Body',
  'iso14001.mainProcessesActivities': 'Food processing, cold storage, packaging, and utility operations',
  'iso14001.certifyingBody': 'CASCO Certification Body',
  'iso50001.enmsBoundariesSites': 'Main manufacturing plant, cold storage warehouse, and central utility building',
  'iso50001.energyConsumers': 'Boilers, refrigeration, and compressed air systems',
  'iso50001.enpi': 'kWh per ton of finished product',
  'iso50001.monitoringTools': 'Utility meters and monthly energy dashboard',
  'iso45001.criticalRisks': 'Working at height, forklift traffic, and chemical handling',
  'iso45001.complianceLaws': 'Occupational Health and Safety Law and factory regulations',
  'iso45001.seriousAccidentsDetails': 'Minor lost-time incident investigated with corrective actions closed',
  'iso45001.certifyingBody': 'CASCO Certification Body',
  'iso22000.foodCategoriesScope': 'CI, CIII',
  'iso22000.allergensList': 'Gluten, milk, and soy',
  'iso22000.productionSeasonality': 'Year-round',
  'iso22301.mtpd': '24 hours',
  'iso27001.mainCloudServicesList': 'Microsoft Azure, Microsoft 365, and cloud backup vault',
  'iso27001.soaVersionAndDate': 'v2.1 | 2026-01-15',
  'iso13485.designOrManufacture': 'Both',
  'iso13485.sterilizationInHouse': 'In-house',
  'iso13485.deviceClasses': 'Class I and Class IIa devices',
  'iso13485.deviceFamilyTechnicalAreas':
    'Family 1: Non-active medical devices; Family 2: Sterilization methods for medical devices',
  'iso13485.deviceTypes': 'Sterile, Non-active',
  'iso13485.regulatoryMarkets': 'Saudi Arabia, UAE, and Egypt',
}

export function displaySpecAnswer(questionKey: string | undefined, answer: unknown): unknown {
  if (typeof answer !== 'string') return answer
  const trimmed = answer.trim()
  if (/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(trimmed)) return new Date(trimmed).toLocaleDateString('en-GB')
  if (trimmed.toLowerCase() !== 'sample response') return answer
  return questionKey ? SAMPLE_SPEC_TEXT[questionKey] ?? 'Documented and available for review' : 'Documented and available for review'
}
