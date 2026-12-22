export interface ContactItem {
  id: string
  contactCode: string
  clientName: string
  clientCode: string
  country: string
  firstName: string
  lastName: string
  email: string
  jobTitle: string
  phoneNumber: string
  phonePrefix: string
  linkedSites: string[]
  isPrimaryContact: boolean
  isAuthorizedSignatory: boolean
  inviteToPortal: boolean
  status: 'active' | 'inactive' | 'pending'
  createdAt: string
}

export interface ContactsFilterParams {
  searchQuery?: string
  client?: string
  country?: string
  status?: string
}

let contactsMemoryStore: ContactItem[] = [] // no backend yet: the register starts empty (was sample data)

export function getContacts(params?: ContactsFilterParams): Promise<ContactItem[]> {
  return new Promise((resolve) => {
    setTimeout(() => {
      let result = [...contactsMemoryStore]
      if (params?.searchQuery) {
        const q = params.searchQuery.toLowerCase().trim()
        result = result.filter(
          (c) =>
            c.firstName.toLowerCase().includes(q) ||
            c.lastName.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.clientName.toLowerCase().includes(q) ||
            c.jobTitle.toLowerCase().includes(q) ||
            c.contactCode.toLowerCase().includes(q)
        )
      }
      if (params?.client && params.client !== 'all') {
        result = result.filter((c) => c.clientCode === params.client)
      }
      if (params?.status && params.status !== 'all') {
        result = result.filter((c) => c.status === params.status)
      }
      resolve(result)
    }, 200)
  })
}

export function createContact(data: Omit<ContactItem, 'id' | 'contactCode' | 'createdAt' | 'status'>): Promise<ContactItem> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const newContact: ContactItem = {
        ...data,
        id: `cnt-${Date.now()}`,
        contactCode: `CNT-00${contactsMemoryStore.length + 1}`,
        createdAt: new Date().toISOString().split('T')[0],
        status: 'active',
      }
      contactsMemoryStore = [newContact, ...contactsMemoryStore]
      resolve(newContact)
    }, 250)
  })
}
