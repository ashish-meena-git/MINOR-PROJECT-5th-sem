export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport & Fuel',
  'Bills & Utilities',
  'Shopping',
  'Entertainment',
  'Health & Pharmacy',
  'Travel',
  'Education',
  'Rent & Housing',
  'Transfers',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const PAYMENT_CHANNELS = [
  'UPI',
  'Offline Cash',
  'Card',
  'Receipt Scan',
] as const;

export type PaymentChannel = (typeof PAYMENT_CHANNELS)[number];

export const UPI_APPS = [
  'GPay',
  'PhonePe',
  'Paytm',
  'BHIM',
  'Amazon Pay',
  'CRED',
  'Cash',
  'Card',
  'Other',
] as const;

export type UpiApp = (typeof UPI_APPS)[number];

export const UPI_PROVIDERS = [
  'GPay',
  'PhonePe',
  'Paytm',
  'BHIM',
  'Amazon Pay',
  'CRED',
  'Offline Cash',
  'Card',
] as const;

export type UpiProvider = (typeof UPI_PROVIDERS)[number];

export type TransactionSource =
  | 'upi_sync'
  | 'offline_manual'
  | 'receipt_scan'
  | 'statement_import';

export interface ExpenseTransaction {
  id: string;
  ownerId: string;
  merchant: string;
  amount: number;
  category: ExpenseCategory;
  paymentChannel: PaymentChannel;
  upiApp: UpiApp;
  upiRefId: string;
  date: string; // YYYY-MM-DD
  notes: string;
  source: TransactionSource;
  lineItems: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UpiAccount {
  id: string;
  ownerId: string;
  provider: UpiProvider;
  upiHandle: string;
  bankName: string;
  connected: boolean;
  lastSyncedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryBudget {
  id: string;
  ownerId: string;
  category: ExpenseCategory;
  monthlyLimit: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  monthlyBudget: number;
  currency: 'INR';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScannedReceipt {
  merchant: string;
  amount: number;
  date: string;
  category: ExpenseCategory;
  upiApp: UpiApp;
  upiRefId: string;
  lineItems: string[];
  notes: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface ParsedUpiItem {
  merchant: string;
  amount: number;
  date: string;
  category: ExpenseCategory;
  upiApp: UpiApp;
  upiRefId: string;
  notes: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Food & Dining': '#0D9488',
  'Groceries': '#16A34A',
  'Transport & Fuel': '#0284C7',
  'Bills & Utilities': '#D97706',
  'Shopping': '#7C3AED',
  'Entertainment': '#DB2777',
  'Health & Pharmacy': '#DC2626',
  'Travel': '#2563EB',
  'Education': '#4F46E5',
  'Rent & Housing': '#475569',
  'Transfers': '#64748B',
  'Other': '#94A3B8',
};

export const UPI_BRAND_META: Record<
  UpiProvider,
  { handleSuffix: string; defaultBank: string; accent: string }
> = {
  GPay: { handleSuffix: '@okaxis', defaultBank: 'Axis Bank', accent: '#0284C7' },
  PhonePe: { handleSuffix: '@ybl', defaultBank: 'YES Bank', accent: '#6D28D9' },
  Paytm: { handleSuffix: '@paytm', defaultBank: 'HDFC Bank', accent: '#0EA5E9' },
  BHIM: { handleSuffix: '@upi', defaultBank: 'State Bank of India', accent: '#0D9488' },
  'Amazon Pay': { handleSuffix: '@apl', defaultBank: 'ICICI Bank', accent: '#D97706' },
  CRED: { handleSuffix: '@axisb', defaultBank: 'Axis Bank', accent: '#0F172A' },
  'Offline Cash': { handleSuffix: 'Physical Wallet', defaultBank: 'Cash in Hand', accent: '#16A34A' },
  Card: { handleSuffix: 'Debit / Credit', defaultBank: 'HDFC Bank', accent: '#475569' },
};

export const BLUEPRINT_LIMITS = {
  merchantMax: 120,
  upiHandleMax: 100,
  bankNameMax: 80,
  upiRefIdMax: 80,
  notesMax: 300,
  lineItemMax: 140,
  lineItemsCountMax: 15,
  displayNameMax: 100,
  amountMax: 10_000_000,
};

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}
