export interface ReviewQueueItem {
  id: string
  clientId?: string
  applicationNumber: string
  receivedDate: string
  receivedDateRaw: string
  clientName: string
  clientCode: string
  country: string
  standard: string
  standardDescription: string
  reviewer: string
  reviewerInitials?: string
  dueDate: string
  dueDaysLeft: number
  status:
    | 'ready_for_review'
    | 'in_progress'
    | 'clarification_requested'
    | 'approved'
    | 'rejected'
    | 'quotation_created'
    | 'quotation_issued'
    | 'quotation_accepted'
    | 'quotation_rejected'
  statusLabel: string
  /** i18n key for the label, so both locales read the same words as the register. */
  statusLabelKey?: string
}

export interface ReviewQueueFilterParams {
  searchQuery?: string
  startDate?: string
  endDate?: string
  country?: string
  status?: string
  sortBy?: string
}

export async function getReviewQueueItems(
  params?: ReviewQueueFilterParams
): Promise<ReviewQueueItem[]> {
  const { listCabApplications } = await import('@/lib/api/cabApplicationRegisterApi')
  const applications = await listCabApplications()
  let list: ReviewQueueItem[] = applications
    .filter((application) => application.status !== 'DRAFT')
    .map((application) => {
      const received = new Date(application.updatedAt)
      const due = new Date(received)
      due.setDate(due.getDate() + 14)
      const dueDaysLeft = Math.ceil((due.getTime() - Date.now()) / 86_400_000)
      // Finding 10: every application status maps to its own queue state. The four
      // quotation statuses used to fall through to "Ready for review".
      const statusByApplicationStatus: Record<
        string,
        { status: ReviewQueueItem['status']; statusLabel: string; labelKey: string }
      > = {
        SUBMITTED: { status: 'ready_for_review', statusLabel: 'Ready for review', labelKey: 'submitted' },
        UNDER_REVIEW: { status: 'in_progress', statusLabel: 'In progress', labelKey: 'underReview' },
        APPROVED: { status: 'approved', statusLabel: 'Approved', labelKey: 'approved' },
        REJECTED: { status: 'rejected', statusLabel: 'Rejected', labelKey: 'rejected' },
        QUOTATION_CREATED: {
          status: 'quotation_created',
          statusLabel: 'Quotation drafted',
          labelKey: 'quotationCreated',
        },
        QUOTATION_ISSUED: {
          status: 'quotation_issued',
          statusLabel: 'Quotation issued',
          labelKey: 'quotationIssued',
        },
        QUOTATION_ACCEPTED: {
          status: 'quotation_accepted',
          statusLabel: 'Quotation accepted',
          labelKey: 'quotationAccepted',
        },
        QUOTATION_REJECTED: {
          status: 'quotation_rejected',
          statusLabel: 'Quotation rejected',
          labelKey: 'quotationRejected',
        },
      }
      const mapped = statusByApplicationStatus[application.status] ?? statusByApplicationStatus.SUBMITTED
      const status = mapped.status
      const statusLabel = mapped.statusLabel
      const statusLabelKey = `cab.applicationRegister.status.${mapped.labelKey}`

      return {
        id: application.id,
        clientId: application.clientId,
        applicationNumber: application.applicationCode,
        receivedDate: received.toLocaleDateString(),
        receivedDateRaw: application.updatedAt,
        clientName: application.clientName,
        clientCode: application.clientCode,
        country: application.countryCode || '—',
        standard: application.standards[0] || '—',
        standardDescription: application.standards.slice(1).join(', '),
        // Finding 10: no reviewer is assigned in the API, so the queue shows none.
        reviewer: '—',
        dueDate: due.toLocaleDateString(),
        dueDaysLeft,
        status,
        statusLabel,
        statusLabelKey,
      } satisfies ReviewQueueItem
    })

  if (params?.searchQuery) {
    const q = params.searchQuery.toLowerCase().trim()
    list = list.filter(
      (item) =>
        item.applicationNumber.toLowerCase().includes(q) ||
        item.clientName.toLowerCase().includes(q) ||
        item.clientCode.toLowerCase().includes(q) ||
        item.standard.toLowerCase().includes(q)
    )
  }

  if (params?.startDate) {
    const start = new Date(params.startDate).getTime()
    list = list.filter((item) => new Date(item.receivedDateRaw).getTime() >= start)
  }

  if (params?.endDate) {
    const end = new Date(params.endDate).getTime()
    list = list.filter((item) => new Date(item.receivedDateRaw).getTime() <= end)
  }

  if (params?.country && params.country !== 'all') {
    list = list.filter((item) => item.country.toLowerCase() === params.country?.toLowerCase())
  }

  if (params?.status && params.status !== 'all') {
    list = list.filter((item) => item.status === params.status)
  }

  if (params?.sortBy === 'oldest') {
    list.sort((a, b) => new Date(a.receivedDateRaw).getTime() - new Date(b.receivedDateRaw).getTime())
  } else if (params?.sortBy === 'dueSoonest') {
    list.sort((a, b) => a.dueDaysLeft - b.dueDaysLeft)
  } else {
    // newest default
    list.sort((a, b) => new Date(b.receivedDateRaw).getTime() - new Date(a.receivedDateRaw).getTime())
  }

  return list
}
