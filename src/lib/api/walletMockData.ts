export type WalletPaymentMethod = 'mada' | 'bank_transfer' | 'visa'

export type WalletTransactionStatus = 'successful' | 'pending' | 'failed'

export interface WalletTransaction {
  id: string
  transactionNumber: string
  date: string
  statementTitle: string
  statementSubtitle?: string
  paymentMethod: WalletPaymentMethod
  amount: number
  status: WalletTransactionStatus
}

export interface WalletBalance {
  availableCredit: number
  suspendedBalance: number
  financialDues: number
  refundsUnderReview: number
}

export interface LinkedBankAccount {
  id: string
  bankName: string
  accountHolderName: string
}

export interface SavedVisaCard {
  id: string
  paymentMethodName: string
  cardHolderName: string
  cardNumberMasked: string
}

export const MOCK_SAVED_VISA_CARDS: SavedVisaCard[] = []

export const MOCK_WALLET_BALANCE: WalletBalance = {
  availableCredit: 0,
  suspendedBalance: 0,
  financialDues: 0,
  refundsUnderReview: 0,
}

export const MOCK_LINKED_ACCOUNTS: LinkedBankAccount[] = []

/** @deprecated Use MOCK_LINKED_ACCOUNTS */
export const MOCK_LINKED_ACCOUNT: LinkedBankAccount = {
  id: '',
  bankName: '',
  accountHolderName: '',
}

export const MOCK_WALLET_TRANSACTIONS: WalletTransaction[] = []

export function formatWalletAmount(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
