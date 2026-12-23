import type { Invoice, InvoiceStatus } from '@/lib/api/invoicesApi'

/**
 * What the client still owes, read from the invoice of the order.
 *
 * The fee task on the client dashboard used to come from the application
 * status alone: an accepted offer always produced "Collection of fees,
 * pending", so the task stayed after the invoice was paid and said nothing
 * about the money. The invoice is the record of the money, so it decides the
 * task, and anything that shows the same fee reads it from here.
 */

/**
 * The one state that means the money is in. Everything else still owes it.
 *
 * Reading it this way, rather than listing PENDING and OVERDUE as outstanding,
 * means a state the API adds later (a partial payment, a disputed invoice) keeps
 * the fee on the client's list instead of being read as settled.
 */
export const SETTLED_INVOICE_STATUS: InvoiceStatus = 'PAYMENT_MADE'

/** States that mean the bill no longer stands: nothing is owed on them. */
export const VOID_INVOICE_STATUSES = ['CANCELLED', 'CANCELED', 'VOID', 'VOIDED'] as const

/** The states worth naming in the task: overdue money is urgent, the rest pending. */
export const OUTSTANDING_INVOICE_STATUSES = ['PENDING', 'OVERDUE'] as const

export type OutstandingInvoiceStatus = (typeof OUTSTANDING_INVOICE_STATUSES)[number]

/**
 * Whether the invoice still asks for money.
 *
 * Paid and void are the only answers that clear it. A status the type does not name
 * yet, and an invoice with no status at all, count as outstanding: unknown is not
 * paid, and hiding a bill is worse than showing one that turns out to be settled.
 */
export function isInvoiceOutstanding(status: InvoiceStatus | null | undefined): boolean {
  if (status === SETTLED_INVOICE_STATUS) return false
  if (!status) return true
  return !VOID_INVOICE_STATUSES.includes(status as (typeof VOID_INVOICE_STATUSES)[number])
}

/** The state the task shows for an outstanding invoice. */
export function outstandingStatus(status: InvoiceStatus): OutstandingInvoiceStatus {
  return status === 'OVERDUE' ? 'OVERDUE' : 'PENDING'
}

/** What the client's invoices say about each order, in one place. */
export interface ClientFeeState {
  /** Orders that have an invoice at all, paid or not. */
  invoiced: Set<string>
  /** Orders with money still outstanding, and the state to show. */
  outstanding: Map<string, OutstandingInvoiceStatus>
}

/**
 * One pass over the client's invoices. Order numbers are compared the way the
 * invoice list prints them, trimmed and upper-cased, because the application and
 * the invoice do not share a casing. An overdue invoice outranks a pending one on
 * the same order.
 */
export function feeStateByOrder(
  invoices: readonly Pick<Invoice, 'orderNumber' | 'status'>[],
): ClientFeeState {
  const invoiced = new Set<string>()
  const outstanding = new Map<string, OutstandingInvoiceStatus>()
  for (const invoice of invoices) {
    const order = invoice.orderNumber?.trim().toUpperCase()
    if (!order) continue
    invoiced.add(order)
    if (!isInvoiceOutstanding(invoice.status)) continue
    if (outstanding.get(order) !== 'OVERDUE') outstanding.set(order, outstandingStatus(invoice.status))
  }
  return { invoiced, outstanding }
}

/** Overdue money is urgent; anything else still outstanding is simply pending. */
export function feeTaskStatus(status: InvoiceStatus): 'urgent' | 'pending' {
  return status === 'OVERDUE' ? 'urgent' : 'pending'
}
