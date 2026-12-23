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

/**
 * The order numbers that still have money outstanding, with the state to show.
 * One entry per order, and an overdue invoice outranks a pending one on the
 * same order. Order numbers are compared the way the invoice list prints them,
 * trimmed and upper-cased, because the application and the invoice do not share
 * a casing.
 */
export function outstandingFeeOrders(
  invoices: readonly Pick<Invoice, 'orderNumber' | 'status'>[],
): Map<string, OutstandingInvoiceStatus> {
  const orders = new Map<string, OutstandingInvoiceStatus>()
  for (const invoice of invoices) {
    const order = invoice.orderNumber?.trim().toUpperCase()
    if (!order || !isInvoiceOutstanding(invoice.status)) continue
    if (orders.get(order) !== 'OVERDUE') orders.set(order, invoice.status)
  }
  return orders
}

/** Overdue money is urgent; anything else still outstanding is simply pending. */
export function feeTaskStatus(status: InvoiceStatus): 'urgent' | 'pending' {
  return status === 'OVERDUE' ? 'urgent' : 'pending'
}
