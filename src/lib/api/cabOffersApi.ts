export interface OfferFeeItem {
  id: string
  description: string
  amount: number
}

export type OfferStatus = 'draft' | 'pending_approval' | 'approved' | 'issued' | 'rejected' | 'void'

export interface OfferItem {
  id: string
  offerNumber: string
  clientName: string
  clientCode: string
  country: string
  primaryContact: string
  contactEmail: string
  relatedApplication: string
  applicationStandard: string
  applicationScope: string
  currency: string
  validUntil: string
  paymentTerms: string
  notes?: string
  fees: OfferFeeItem[]
  travelCosts: 'Included' | 'Excluded' | 'Reimbursed'
  optionalDiscount: number
  termsAttachmentName?: string
  approvalRoute: string
  status: OfferStatus
  statusLabel: string
  createdAt: string
  history?: Array<{
    action: string
    by: string
    date: string
  }>
}

export interface OfferFilterParams {
  searchQuery?: string
  startDate?: string
  endDate?: string
  country?: string
  status?: string
}

let offersMemoryStore: OfferItem[] = [] // no backend yet: the register starts empty (was sample data)

export function getOffers(params?: OfferFilterParams): Promise<OfferItem[]> {
  return new Promise((resolve) => {
    setTimeout(() => {
      let result = [...offersMemoryStore]
      if (params?.searchQuery) {
        const q = params.searchQuery.toLowerCase().trim()
        result = result.filter(
          (o) =>
            o.offerNumber.toLowerCase().includes(q) ||
            o.clientName.toLowerCase().includes(q) ||
            o.relatedApplication.toLowerCase().includes(q) ||
            o.primaryContact.toLowerCase().includes(q)
        )
      }
      if (params?.country && params.country !== 'all') {
        result = result.filter((o) => o.country.toLowerCase() === params.country?.toLowerCase())
      }
      if (params?.status && params.status !== 'all') {
        result = result.filter((o) => o.status === params.status)
      }
      resolve(result)
    }, 200)
  })
}

export function getOfferById(id: string): Promise<OfferItem | null> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const found = offersMemoryStore.find((o) => o.id === id || o.offerNumber.toLowerCase() === id.toLowerCase())
      resolve(found || null)
    }, 150)
  })
}

export function createOffer(data: Omit<OfferItem, 'id' | 'offerNumber' | 'createdAt' | 'statusLabel'>): Promise<OfferItem> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const nextNum = `OF-00${offersMemoryStore.length + 24}`
      const newOffer: OfferItem = {
        ...data,
        id: nextNum.toLowerCase(),
        offerNumber: nextNum,
        createdAt: new Date().toISOString().split('T')[0],
        statusLabel: data.status === 'pending_approval' ? 'Pending approval' : 'Draft',
      }
      offersMemoryStore = [newOffer, ...offersMemoryStore]
      resolve(newOffer)
    }, 250)
  })
}

export function updateOfferStatus(id: string, newStatus: OfferStatus): Promise<boolean> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const index = offersMemoryStore.findIndex((o) => o.id === id || o.offerNumber === id)
      if (index !== -1) {
        offersMemoryStore[index].status = newStatus
        offersMemoryStore[index].statusLabel =
          newStatus === 'issued'
            ? 'Issued'
            : newStatus === 'approved'
            ? 'Approved'
            : newStatus === 'pending_approval'
            ? 'Pending approval'
            : newStatus === 'void'
            ? 'Void'
            : 'Draft'
        resolve(true)
      } else {
        resolve(false)
      }
    }, 200)
  })
}
