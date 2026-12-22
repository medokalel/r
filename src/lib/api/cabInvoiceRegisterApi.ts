export type CabInvoiceStatus = 'Unpaid' | 'Paid' | 'Partially paid' | 'Draft' | 'Issued'

export interface CabCreditNote {
  id: string
  creditNoteNumber: string
  /** Stable link to the original invoice — never detached. */
  linkedInvoiceId: string
  linkedInvoiceNumber: string
  amount: number
  currency: string
  reason: string
  createdOn: string
}
export interface CabInvoiceItem {
  id: string
  invoiceNumber: string
  clientName: string
  clientCode: string
  country: string
  issuedDate: string
  dueDate: string
  currency: string
  amount: number
  paidAmount: number
  balance: number
  status: CabInvoiceStatus
  /** CAB-client relationship scope — never cross-tenant sharing. */
  organizationId: string
  siteId: string
  contactId: string
  documentIds: string[]
  relatedOrder: string
  orderStatus: string
  relatedApplication: string
  poReference?: string
  primaryContact: string
  contactEmail: string
  billingAddress: {
    name: string
    line1: string
    cityArea: string
    country: string
  }
  taxRate?: {
    id: string
    label: string
    percentage: number
  }
  items: Array<{
    id: string
    name: string
    description: string
    qty: number
    unitPrice: number
    amount: number
  }>
  installments: Array<{
    id: string
    dueDate: string
    amount: number
    status: 'Pending' | 'Paid'
  }>
  attachments: Array<{
    id: string
    name: string
    type: string
    size: string
    uploadedOn: string
  }>
  payments: Array<{
    id: string
    amount: number
    date: string
    method: string
    reference: string
    note?: string
  }>
}

export interface CabInvoiceFilterParams {
  searchQuery?: string
  startDate?: string
  endDate?: string
  country?: string
  paymentStatus?: string
}

let cabInvoicesStore: CabInvoiceItem[] = [] // no backend yet: the register starts empty (was sample data)

export function getCabInvoices(params?: CabInvoiceFilterParams): Promise<CabInvoiceItem[]> {
  return new Promise((resolve) => {
    setTimeout(() => {
      let results = [...cabInvoicesStore]
      if (params?.searchQuery) {
        const q = params.searchQuery.toLowerCase().trim()
        results = results.filter(
          (inv) =>
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.clientName.toLowerCase().includes(q) ||
            inv.clientCode.toLowerCase().includes(q)
        )
      }
      if (params?.country && params.country !== 'all') {
        results = results.filter((inv) => inv.country.toLowerCase() === params.country?.toLowerCase())
      }
      if (params?.paymentStatus && params.paymentStatus !== 'all') {
        results = results.filter((inv) => inv.status.toLowerCase() === params.paymentStatus?.toLowerCase())
      }
      resolve(results)
    }, 180)
  })
}

export function getCabInvoiceById(id: string): Promise<CabInvoiceItem | null> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const inv = cabInvoicesStore.find(
        (i) => i.id === id || i.invoiceNumber.toLowerCase() === id.toLowerCase()
      )
      resolve(inv || null)
    }, 150)
  })
}

export function recordPayment(
  invoiceId: string,
  payment: { amount: number; date: string; method: string; reference: string; note?: string }
): Promise<CabInvoiceItem | null> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const idx = cabInvoicesStore.findIndex(
        (i) => i.id === invoiceId || i.invoiceNumber.toLowerCase() === invoiceId.toLowerCase()
      )
      if (idx === -1) {
        reject(new Error('INVOICE_NOT_FOUND'))
        return
      }
      const inv = cabInvoicesStore[idx]
      // Finalized invoices stay immutable — payments only allocate against the balance.
      if (inv.status === 'Issued' || inv.status === 'Paid') {
        if (inv.balance <= 0) {
          reject(new Error('INVOICE_SETTLED'))
          return
        }
      }
      if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
        reject(new Error('INVALID_AMOUNT'))
        return
      }
      if (payment.amount - inv.balance > 0.009) {
        reject(new Error('AMOUNT_EXCEEDS_BALANCE'))
        return
      }
      if (!payment.date || !payment.method) {
        reject(new Error('PAYMENT_DETAILS_REQUIRED'))
        return
      }
      {
        const current = cabInvoicesStore[idx]
        const newPaid = current.paidAmount + payment.amount
        const newBalance = Math.max(0, current.amount - newPaid)
        const newStatus: CabInvoiceStatus =
          newBalance === 0 ? 'Paid' : newPaid > 0 ? 'Partially paid' : 'Unpaid'

        const updated: CabInvoiceItem = {
          ...current,
          paidAmount: newPaid,
          balance: newBalance,
          status: newStatus,
          payments: [
            ...current.payments,
            {
              id: `pay-${Date.now()}`,
              ...payment,
            },
          ],
        }
        cabInvoicesStore[idx] = updated
        resolve(updated)
      }
    }, 200)
  })
}

export function updateInvoiceTax(
  invoiceId: string,
  taxRate: { id: string; label: string; percentage: number }
): Promise<CabInvoiceItem | null> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const idx = cabInvoicesStore.findIndex(
        (i) => i.id === invoiceId || i.invoiceNumber.toLowerCase() === invoiceId.toLowerCase()
      )
      if (idx === -1) {
        reject(new Error('INVOICE_NOT_FOUND'))
        return
      }
      const inv = cabInvoicesStore[idx]
      // Finalized invoices are immutable — tax cannot change after issue.
      if (inv.status === 'Issued' || inv.status === 'Paid' || inv.status === 'Partially paid') {
        reject(new Error('INVOICE_IMMUTABLE'))
        return
      }
      if (idx !== -1) {
        cabInvoicesStore[idx].taxRate = taxRate
        resolve(cabInvoicesStore[idx])
      } else {
        resolve(null)
      }
    }, 150)
  })
}

/** Draft save permits incomplete later-stage data (billing/tax may be missing). */
export function saveInvoiceDraft(
  invoiceId: string,
  patch: Partial<CabInvoiceItem>
): Promise<CabInvoiceItem | null> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const idx = cabInvoicesStore.findIndex(
        (i) => i.id === invoiceId || i.invoiceNumber.toLowerCase() === invoiceId.toLowerCase()
      )
      if (idx === -1) {
        reject(new Error('INVOICE_NOT_FOUND'))
        return
      }
      const current = cabInvoicesStore[idx]
      if (current.status !== 'Draft' && current.status !== 'Unpaid') {
        reject(new Error('INVOICE_IMMUTABLE'))
        return
      }
      const updated: CabInvoiceItem = {
        ...current,
        ...patch,
        id: current.id,
        invoiceNumber: current.invoiceNumber,
        // Tenant scope is stable within the CAB-client relationship.
        organizationId: current.organizationId,
        siteId: current.siteId,
        contactId: current.contactId,
        documentIds: current.documentIds,
        status: 'Draft',
        paidAmount: current.paidAmount,
        balance: current.balance,
        payments: current.payments,
      }
      cabInvoicesStore[idx] = updated
      resolve(updated)
    }, 150)
  })
}

export interface InvoiceIssueGate {
  ok: boolean
  missingBilling: boolean
  missingTax: boolean
}

/** Issuing requires billing + applicable tax configuration. */
export function getInvoiceIssueGate(invoice: CabInvoiceItem): InvoiceIssueGate {
  const billing = invoice.billingAddress
  const missingBilling = !billing || !billing.name?.trim() || !billing.line1?.trim() || !billing.country?.trim()
  const missingTax = !invoice.taxRate
  return { ok: !missingBilling && !missingTax, missingBilling, missingTax }
}

/** Issue a draft invoice — the finalized invoice becomes immutable. */
export function issueInvoice(invoiceId: string): Promise<CabInvoiceItem | null> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const idx = cabInvoicesStore.findIndex(
        (i) => i.id === invoiceId || i.invoiceNumber.toLowerCase() === invoiceId.toLowerCase()
      )
      if (idx === -1) {
        reject(new Error('INVOICE_NOT_FOUND'))
        return
      }
      const current = cabInvoicesStore[idx]
      if (current.status !== 'Draft' && current.status !== 'Unpaid') {
        reject(new Error('INVOICE_IMMUTABLE'))
        return
      }
      const gate = getInvoiceIssueGate(current)
      if (!gate.ok) {
        reject(new Error(gate.missingBilling ? 'BILLING_REQUIRED' : 'TAX_REQUIRED'))
        return
      }
      const updated: CabInvoiceItem = { ...current, status: current.paidAmount > 0 ? current.status : 'Issued' }
      // Draft with no payments moves to Issued (still immutable for header/tax/items).
      if (current.status === 'Draft' && current.paidAmount <= 0) {
        updated.status = 'Issued'
        updated.balance = updated.amount
      }
      cabInvoicesStore[idx] = updated
      resolve(updated)
    }, 180)
  })
}

let cabCreditNotesStore: CabCreditNote[] = []

/** Credit note stays linked to the original — issued invoices are never deleted. */
export function createCreditNote(
  invoiceId: string,
  input: { amount: number; reason: string }
): Promise<CabCreditNote> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const inv = cabInvoicesStore.find(
        (i) => i.id === invoiceId || i.invoiceNumber.toLowerCase() === invoiceId.toLowerCase()
      )
      if (!inv) {
        reject(new Error('INVOICE_NOT_FOUND'))
        return
      }
      if (inv.status === 'Draft') {
        reject(new Error('CREDIT_NOTE_REQUIRES_ISSUED'))
        return
      }
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        reject(new Error('INVALID_AMOUNT'))
        return
      }
      if (!input.reason?.trim()) {
        reject(new Error('REASON_REQUIRED'))
        return
      }
      const note: CabCreditNote = {
        id: `cn-${Date.now()}`,
        creditNoteNumber: `CN-${inv.invoiceNumber.replace(/^INV-/, '')}-${String(cabCreditNotesStore.length + 1).padStart(2, '0')}`,
        linkedInvoiceId: inv.id,
        linkedInvoiceNumber: inv.invoiceNumber,
        amount: input.amount,
        currency: inv.currency,
        reason: input.reason.trim(),
        createdOn: new Date().toISOString(),
      }
      cabCreditNotesStore = [...cabCreditNotesStore, note]
      resolve(note)
    }, 180)
  })
}
