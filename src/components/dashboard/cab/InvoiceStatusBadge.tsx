import { useTranslation } from 'react-i18next'
import { StatusBadge, type StatusBadgeTone } from '@/components/ui'
import type { CabInvoiceStatus } from '@/lib/api/cabInvoiceRegisterApi'

const TONE: Record<CabInvoiceStatus, StatusBadgeTone> = { DRAFT: 'neutral', UNPAID: 'error', PARTIALLY_PAID: 'info', PAID: 'success', CANCELLED: 'neutral' }

export function InvoiceStatusBadge({ status }: { status: CabInvoiceStatus }) {
  const { t } = useTranslation()
  return <StatusBadge tone={TONE[status]}>{t(`cab.invoices.status.${status}`)}</StatusBadge>
}
