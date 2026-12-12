import type { ExpenseCategory, UpiAccount, UpiApp, UpiProvider } from '../types';
import type { NewTransactionInput } from './firestoreService';

interface RawUpiFeedRecord {
  utr: string;
  vpaOrMerchant: string;
  amount: number;
  daysAgo: number;
  provider: UpiProvider;
  note: string;
}

const MERCHANT_RULES: Array<{ pattern: RegExp; cleanName: string; category: ExpenseCategory }> = [
  { pattern: /swiggy\s*instamart|blinkit|zepto|bigbasket|dmart|fresh\s*harvest|grofers/i, cleanName: '', category: 'Groceries' },
  { pattern: /swiggy|zomato|starbucks|blue\s*tokai|third\s*wave|chai|cafe|bistro|kfc|dominos|restaurant/i, cleanName: '', category: 'Food & Dining' },
  { pattern: /uber|ola|rapido|metro|irctc|indianoil|hpcl|bpcl|shell|fastag|parking/i, cleanName: '', category: 'Transport & Fuel' },
  { pattern: /airtel|jio|bescom|tata\s*power|act\s*fibernet|mahadiscom|bwssb|gas|broadband|electricity/i, cleanName: '', category: 'Bills & Utilities' },
  { pattern: /amazon|flipkart|myntra|ajio|nykaa|zara|uniqlo|decathlon|croma/i, cleanName: '', category: 'Shopping' },
  { pattern: /apollo|pharmeasy|1mg|medplus|clinic|diagnostic|pharmacy/i, cleanName: '', category: 'Health & Pharmacy' },
  { pattern: /bookmyshow|pvr|inox|netflix|spotify|youtube|playstation/i, cleanName: '', category: 'Entertainment' },
  { pattern: /indigo|air\s*india|makemytrip|goibibo|airbnb|vistara/i, cleanName: '', category: 'Travel' },
  { pattern: /udemy|coursera|books|crossword|tuition/i, cleanName: '', category: 'Education' },
  { pattern: /nobroker|rent|maintenance|society/i, cleanName: '', category: 'Rent & Housing' },
];

export function normalizeMerchantName(raw: string): string {
  return raw
    .replace(/^(UPI\/DR\/\d+\/|UPI-|PAY\s+TO\s+)/i, '')
    .replace(/\*+/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/@[a-z0-9]+$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toUpperCase()))
    .join(' ')
    .slice(0, 120) || 'UPI Merchant';
}

export function categorizeMerchantHeuristic(merchant: string, notes = ''): ExpenseCategory {
  const combined = `${merchant} ${notes}`;
  for (const rule of MERCHANT_RULES) {
    if (rule.pattern.test(combined)) {
      return rule.category;
    }
  }
  return 'Other';
}

function isoDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

const PROVIDER_TEMPLATES: Record<string, RawUpiFeedRecord[]> = {
  GPay: [
    { utr: '434819204411', vpaOrMerchant: 'BLUE TOKAI COFFEE*BLR', amount: 340, daysAgo: 0, provider: 'GPay', note: 'UPI Intent · Specialty Coffee' },
    { utr: '434819204412', vpaOrMerchant: 'BLINKIT*GROCERY', amount: 685, daysAgo: 1, provider: 'GPay', note: '10-min grocery order' },
    { utr: '434819204413', vpaOrMerchant: 'UBER INDIA*RIDE', amount: 245, daysAgo: 2, provider: 'GPay', note: 'Morning commute cab' },
  ],
  PhonePe: [
    { utr: '434819205501', vpaOrMerchant: 'ZEPTO*QUICKCOMMERCE', amount: 540, daysAgo: 0, provider: 'PhonePe', note: 'Milk, fruits, bread' },
    { utr: '434819205502', vpaOrMerchant: 'AIRTEL*POSTPAID', amount: 799, daysAgo: 3, provider: 'PhonePe', note: 'Monthly mobile bill' },
    { utr: '434819205503', vpaOrMerchant: 'APOLLO PHARMACY', amount: 420, daysAgo: 4, provider: 'PhonePe', note: 'Vitamins & essentials' },
  ],
  Paytm: [
    { utr: '434819206601', vpaOrMerchant: 'BENGALURU METRO*NCMC', amount: 120, daysAgo: 1, provider: 'Paytm', note: 'Metro QR ticket' },
    { utr: '434819206602', vpaOrMerchant: 'SWIGGY*DINNER', amount: 465, daysAgo: 2, provider: 'Paytm', note: 'Bowl & beverage order' },
  ],
  BHIM: [
    { utr: '434819207701', vpaOrMerchant: 'INDIANOIL*FUEL STATION', amount: 1150, daysAgo: 3, provider: 'BHIM', note: 'Petrol refill' },
  ],
  'Amazon Pay': [
    { utr: '434819208801', vpaOrMerchant: 'AMAZON RETAIL*ORDER', amount: 1299, daysAgo: 4, provider: 'Amazon Pay', note: 'USB-C hub & stationery' },
  ],
  CRED: [
    { utr: '434819209901', vpaOrMerchant: 'BESCOM*ELECTRICITY', amount: 1840, daysAgo: 5, provider: 'CRED', note: 'Monthly power bill via CRED UPI' },
  ],
};

function mapProviderToUpiApp(provider: UpiProvider): UpiApp {
  if (provider === 'Offline Cash') return 'Cash';
  return provider;
}

export function fetchAndNormalizeUpiFeed(
  connectedAccounts: UpiAccount[],
  existingRefIds: Set<string>
): { normalized: NewTransactionInput[]; syncedProviders: UpiProvider[] } {
  const normalized: NewTransactionInput[] = [];
  const syncedProviders: UpiProvider[] = [];

  for (const account of connectedAccounts) {
    if (!account.connected) continue;
    const templates = PROVIDER_TEMPLATES[account.provider] ?? [];
    if (templates.length > 0) {
      syncedProviders.push(account.provider);
    }

    for (const row of templates) {
      const refId = `UTR-${row.utr}`;
      if (existingRefIds.has(refId)) continue;

      const merchant = normalizeMerchantName(row.vpaOrMerchant);
      const category = categorizeMerchantHeuristic(merchant, row.note);
      normalized.push({
        merchant,
        amount: row.amount,
        category,
        paymentChannel: 'UPI',
        upiApp: mapProviderToUpiApp(account.provider),
        upiRefId: refId,
        date: isoDaysAgo(row.daysAgo),
        notes: `${row.note} (${account.upiHandle})`,
        source: 'upi_sync',
        lineItems: [],
      });
    }
  }

  return { normalized, syncedProviders };
}
