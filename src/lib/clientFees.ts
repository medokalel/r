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

/** Invoice states that still owe the CAB money. */
export const OUTSTANDING_INVOICE_STATUSES = ['PENDING', 'OVERDUE'] as const

export type OutstandingInvoiceStatus = (typeof OUTSTANDING_INVOICE_STATUSES)[number]

export function isInvoiceOutstanding(
  status: InvoiceStatus | null | undefined,
): status is OutstandingInvoiceStatus {
  return status === 'PENDING' || status === 'OVERDUE'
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
    if (outstanding.get(order) !== 'OVERDUE') outstanding.set(order, invoice.status)
  }
  return { invoiced, outstanding }
}

/** Overdue money is urgent; anything else still outstanding is simply pending. */
export function feeTaskStatus(status: InvoiceStatus): 'urgent' | 'pending' {
  return status === 'OVERDUE' ? 'urgent' : 'pending'
}
