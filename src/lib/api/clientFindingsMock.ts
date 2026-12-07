import type { NonconformityItem, NonconformityStatus, NonconformityClassification } from '@/lib/api/cabNonconformitiesApi'

/**
 * PREVIEW ONLY. Hardcoded demo findings (not translated, not persisted, not from any API).
 * To switch off: set USE_CLIENT_FINDINGS_MOCK to false. To remove: delete this file and
 * the import in clientFindingsApi.ts.
 */
export const USE_CLIENT_FINDINGS_MOCK = true

const CLIENT = { clientName: 'Al Noor Food Industries', clientId: 'CL-0001', country: 'Saudi Arabia' }

const CLASS_LABEL: Record<NonconformityClassification, string> = {
  critical: 'Critical', major: 'Major', minor: 'Minor', observation: 'Observation',
}
const STATUS_LABEL: Record<NonconformityStatus, string> = {
  open: 'Open', in_progress: 'In progress', submitted: 'Submitted', closed: 'Closed', overdue: 'Overdue',
}

const ROWS: Array<[NonconformityClassification, NonconformityStatus, string, string, string, string, string]> = [
  // classification, status, clause, text, raised(raw), due(raw), site
  ['major', 'open', 'ISO 22000 8.5.1', 'Temperature monitoring records for the cold room are incomplete for the last three months.', '2026-11-18', '2026-12-18', 'Riyadh Plant'],
  ['minor', 'open', 'ISO 22000 7.2', 'Training records for two new production operators were not available at the time of the audit.', '2026-11-20', '2026-12-20', 'Riyadh Plant'],
  ['critical', 'in_progress', 'ISO 22000 8.9.4', 'Corrective action for a failed metal detector verification was not implemented before product release.', '2026-11-05', '2026-12-05', 'Jeddah Warehouse'],
  ['major', 'in_progress', 'ISO 22000 8.2.4', 'Prerequisite programme for pest control does not include the new packaging area.', '2026-11-10', '2026-12-10', 'Riyadh Plant'],
  ['minor', 'overdue', 'ISO 22000 7.1.5', 'Calibration certificate for the packaging line scale expired in September.', '2026-10-01', '2026-11-01', 'Dammam Site'],
  ['major', 'overdue', 'ISO 22000 8.7', 'Control of monitoring equipment: no calibration schedule for the pH meters in the laboratory.', '2026-09-20', '2026-10-20', 'Riyadh Plant'],
  ['minor', 'submitted', 'ISO 22000 9.2', 'Internal audit programme did not cover the dispatch area in the last cycle.', '2026-10-12', '2026-11-12', 'Jeddah Warehouse'],
  ['observation', 'submitted', 'ISO 22000 5.2', 'Food safety policy is displayed in the head office but not in the production hall.', '2026-10-15', '2026-11-15', 'Riyadh Plant'],
  ['major', 'closed', 'ISO 22000 8.5.2', 'Hazard analysis did not consider allergen cross-contact on line 3.', '2026-08-02', '2026-09-02', 'Riyadh Plant'],
  ['minor', 'closed', 'ISO 22000 7.4', 'Complaint handling records not linked to corrective actions.', '2026-08-10', '2026-09-10', 'Dammam Site'],
  ['observation', 'closed', 'ISO 22000 6.1', 'Risk register review date is not recorded.', '2026-08-14', '2026-09-14', 'Jeddah Warehouse'],
  ['minor', 'open', 'ISO 22000 8.4', 'Emergency preparedness drill for fire was not recorded for the night shift.', '2026-11-22', '2026-12-22', 'Dammam Site'],
  ['major', 'in_progress', 'ISO 22000 8.6', 'Updating of product specification sheets is not controlled for two suppliers.', '2026-11-12', '2026-12-12', 'Jeddah Warehouse'],
  ['minor', 'closed', 'ISO 22000 10.2', 'Nonconformity log does not show the date of effectiveness review.', '2026-07-20', '2026-08-20', 'Riyadh Plant'],
]

const fmt = (raw: string) =>
  new Date(`${raw}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function buildClientFindingsMock(): NonconformityItem[] {
  return ROWS.map(([classification, status, clause, text, raised, due, site], i) => {
    const n = String(i + 1).padStart(4, '0')
    const answered = status === 'submitted' || status === 'closed'
    const history = [
      { id: `h${i}-1`, text: 'Finding raised by the auditor', by: 'Khalid Al-Harbi (Lead Auditor)', at: `${fmt(raised)} 10:15` },
      { id: `h${i}-2`, text: 'Sent to the client for response', by: 'Certification Officer', at: `${fmt(raised)} 14:40` },
      ...(status === 'in_progress' || answered
        ? [{ id: `h${i}-3`, text: 'Client started the response', by: 'Audit Manager', at: fmt(raised) + ' 16:05' }]
        : []),
      ...(answered
        ? [{ id: `h${i}-4`, text: 'Client submitted correction, root cause and corrective action', by: 'Audit Manager', at: fmt(due) + ' 09:30' }]
        : []),
      ...(status === 'closed'
        ? [{ id: `h${i}-5`, text: 'Response verified and finding closed', by: 'Khalid Al-Harbi (Lead Auditor)', at: fmt(due) + ' 15:20' }]
        : []),
    ]
    const attachments = answered || status === 'in_progress'
      ? [
          { id: `a${i}-1`, name: 'corrective-action-evidence.pdf', sizeLabel: '1.4 MB', uploadedBy: 'Audit Manager', uploadedAt: fmt(raised) },
          { id: `a${i}-2`, name: 'site-photos.zip', sizeLabel: '6.2 MB', uploadedBy: 'Audit Manager', uploadedAt: fmt(raised) },
        ]
      : []
    return {
      id: `mock-nc-${n}`,
      ncId: `NC-${n}`,
      findingId: `FND-${String(100 + i)}`,
      auditId: `AUD-2026-${String(10 + (i % 4)).padStart(4, '0')}`,
      ...CLIENT,
      classification,
      classificationLabel: CLASS_LABEL[classification],
      description: `${clause}: ${text}`,
      raisedDate: fmt(raised),
      raisedDateRaw: raised,
      dueDate: fmt(due),
      dueDateRaw: due,
      overdue: status === 'overdue',
      ownerName: 'Audit Manager',
      status,
      statusLabel: STATUS_LABEL[status],
      primaryContactName: 'Audit Manager',
      primaryContactEmail: 'audit.manager@alnoor.example',
      actions: [],
      attachments,
      history,
      clause,
      statement: text,
      siteName: site,
      standard: 'ISO 22000:2018',
    }
  })
}
