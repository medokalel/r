import type { TFunction } from 'i18next'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { ApiError } from '@/lib/api/client'
import { getUserErrorMessage } from '@/lib/errorMessages'

export type CabInvoiceStatus = 'DRAFT' | 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED'
export const PAYMENT_METHODS = ['BANK_TRANSFER', 'CREDIT_CARD', 'CHEQUE', 'CASH'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

/** One line of the register. An accepted quotation has a draft, without a number until it is issued. */
export interface CabInvoiceItem {
  id: string
  number: string | null
  status: CabInvoiceStatus
  overdue: boolean
  currency: string
  total: number
  paid: number
  credited: number
  balance: number
  /** Paid or credited above the total: to give back to the client. */
  refund: number
  issueDate: string | null
  dueDate: string | null
  clientId: string
  clientName: string
  country: string
  orderNumber: string
  applicationId: string | null
}

export interface InvoiceLine {
  type: 'AUDIT' | 'TRAVEL' | 'OTHER'
  standard?: string
  event?: string
  days?: number
  name?: string
  qty: number
  unitPrice: number
  amount: number
}

export interface InvoiceEntry {
  id: string
  number: string | null
  amount: number
  date: string
  method: PaymentMethod | null
  reference: string | null
  reason: string | null
  by: string
}

export interface CabInvoice extends CabInvoiceItem {
  seller: { name: string; registrationNumber: string; vatNumber: string; address: string }
  client: { name: string; registrationNumber: string; address: string; contact: string; email: string; country: string }
  /** The client's address as registered now, to fill the bill-to again. */
  clientAddress: string
  items: InvoiceLine[]
  totals: { subtotal: number; discountPercent: number; discount: number; taxRate: number; tax: number; total: number }
  poReference: string | null
  needsVatNumber: boolean
  /** The invoice tells the client where to pay, so the CAB needs an account in its company profile. */
  needsBankAccount: boolean
  /** Where the receipt the client sent with the quotation stands. */
  receipt?: string
  payments: InvoiceEntry[]
  creditNotes: InvoiceEntry[]
}

export interface InvoiceDraft {
  dueDate?: string | null
  poReference?: string
  billTo?: string
  taxRate?: number
}

const at = (id: string, step = '') => `/cab/invoices/${encodeURIComponent(id)}${step}`
const send = (method: string, path: string, body: object) => authorizedRequest<CabInvoice>(path, { method, body: JSON.stringify(body) })

export const getCabInvoices = () => authorizedRequest<CabInvoiceItem[]>('/cab/invoices')
export const getCabInvoice = (id: string) => authorizedRequest<CabInvoice>(at(id))
export const saveInvoiceDraft = (id: string, draft: InvoiceDraft) => send('PATCH', at(id), draft)
/** Gives the invoice its number and sends it to the client; it cannot change afterwards. */
export const issueInvoice = (id: string, draft: InvoiceDraft) => send('POST', at(id, '/issue'), draft)
export const recordPayment = (id: string, payment: { amount: number; date: string; method: PaymentMethod; reference: string }) => send('POST', at(id, '/payments'), payment)
export const createCreditNote = (id: string, credit: { amount: number; reason: string }) => send('POST', at(id, '/credit-notes'), credit)

/** What the server answered in the reader's language. */
export function invoiceError(error: unknown, t: TFunction): string {
  const code = error instanceof ApiError ? error.code : undefined
  return code ? t(`cab.invoices.errors.${code}`, { defaultValue: '' }) || getUserErrorMessage(error, t) : getUserErrorMessage(error, t)
}

export const invoiceMoney = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
