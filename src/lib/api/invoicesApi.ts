import { authorizedRequest } from '@/lib/api/authorizedClient'
import { listApplications } from '@/lib/api/certificationApplicationApi'
import { getAuthSession, isAuditClientSession } from '@/lib/authStorage'

export type InvoiceStatus = 'PAYMENT_MADE' | 'PENDING' | 'OVERDUE'
export type InvoiceCurrency = 'SAR' | 'USD' | 'EGP' | 'EUR' | 'GBP'

export interface Invoice {
  id: string
  commercialRegisterNumber: string
  username: string
  email: string
  orderNumber: string
  orderStatus: string
  invoiceType: string
  paymentNumber: string
  paymentDate: string
  totalAmount: number
  currency: InvoiceCurrency
  status: InvoiceStatus
  createdAt: string
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface ListInvoicesParams {
  page?: number
  limit?: number
  search?: string
  currency?: InvoiceCurrency
  status?: InvoiceStatus
}

function isSampleSeedInvoice(inv: Invoice): boolean {
  const email = (inv.email ?? '').trim().toLowerCase()
  const order = (inv.orderNumber ?? '').trim().toUpperCase()
  return (
    email.endsWith('@example.com') ||
    email.endsWith('.example') ||
    order.startsWith('PE-QMS-') ||
    order.startsWith('PE-EMS-')
  )
}

export async function listInvoices(params: ListInvoicesParams = {}): Promise<PaginatedResult<Invoice>> {
  const query = new URLSearchParams()
  if (params.page) query.set('page', String(params.page))
  if (params.limit) query.set('limit', String(params.limit))
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.currency) query.set('currency', params.currency)
  if (params.status) query.set('status', params.status)

  const suffix = query.toString() ? `?${query.toString()}` : ''
  const res = await authorizedRequest<PaginatedResult<Invoice>>(`/billing/invoices${suffix}`)
  let items = (res.items ?? []).filter((inv) => !isSampleSeedInvoice(inv))

  if (isAuditClientSession()) {
    const session = getAuthSession()
    const userEmail = session?.user?.email?.trim().toLowerCase() ?? ''
    const orgName = session?.organization?.name?.trim().toLowerCase() ?? ''
    const clientApps = await listApplications().catch(() => [])
    const clientOrderNumbers = new Set(
      clientApps
        .map((app) => app.orderNumber?.trim().toUpperCase())
        .filter((val): val is string => Boolean(val)),
    )

    items = items.filter((inv) => {
      const invEmail = (inv.email ?? '').trim().toLowerCase()
      const invUser = (inv.username ?? '').trim().toLowerCase()
      const invOrder = (inv.orderNumber ?? '').trim().toUpperCase()
      return (
        (userEmail && invEmail === userEmail) ||
        (orgName && invUser === orgName) ||
        (invOrder && clientOrderNumbers.has(invOrder))
      )
    })
  }

  const limit = params.limit ?? res.limit ?? 10
  return {
    ...res,
    items,
    total: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / limit)),
  }
}

export function formatInvoiceDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function formatInvoiceAmount(amount: number): string {
  return amount.toLocaleString('en-US')
}

export function currencySymbol(currency: InvoiceCurrency): string {
  const symbols: Record<InvoiceCurrency, string> = {
    SAR: '﷼',
    USD: '$',
    EGP: 'EGP',
    EUR: '€',
    GBP: '£',
  }
  return symbols[currency]
}
