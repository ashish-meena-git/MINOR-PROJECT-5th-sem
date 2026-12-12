import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  EXPENSE_CATEGORIES,
  PAYMENT_CHANNELS,
  UPI_APPS,
  UPI_PROVIDERS,
  type CategoryBudget,
  type ExpenseCategory,
  type ExpenseTransaction,
  type PaymentChannel,
  type TransactionSource,
  type UpiAccount,
  type UpiApp,
  type UpiProvider,
  type UserProfile,
} from '../types';

function clampStr(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.slice(0, max);
}

function validDate(val: unknown): string {
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  return new Date().toISOString().slice(0, 10);
}

function validAmount(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.min(Math.round(num * 100) / 100, BLUEPRINT_LIMITS.amountMax);
}

function validCategory(val: unknown): ExpenseCategory {
  if (typeof val === 'string' && EXPENSE_CATEGORIES.includes(val as ExpenseCategory)) {
    return val as ExpenseCategory;
  }
  return 'Other';
}

function validChannel(val: unknown): PaymentChannel {
  if (typeof val === 'string' && PAYMENT_CHANNELS.includes(val as PaymentChannel)) {
    return val as PaymentChannel;
  }
  return 'UPI';
}

function validUpiApp(val: unknown): UpiApp {
  if (typeof val === 'string' && UPI_APPS.includes(val as UpiApp)) {
    return val as UpiApp;
  }
  return 'Other';
}

function validProvider(val: unknown): UpiProvider {
  if (typeof val === 'string' && UPI_PROVIDERS.includes(val as UpiProvider)) {
    return val as UpiProvider;
  }
  return 'GPay';
}

function validLineItems(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, BLUEPRINT_LIMITS.lineItemsCountMax)
    .map((item) => item.trim().slice(0, BLUEPRINT_LIMITS.lineItemMax));
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string
): Promise<void> {
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/profile`;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const safeName = clampStr(displayName || 'Fintrack User', BLUEPRINT_LIMITS.displayNameMax, 'Fintrack User');
      await setDoc(userRef, {
        uid,
        displayName: safeName,
        monthlyBudget: 45000,
        currency: 'INR',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (email && email.length >= 3) {
      const privateRef = doc(db, 'users', uid, 'private', 'profile');
      const privateSnap = await getDoc(privateRef);
      if (!privateSnap.exists()) {
        await setDoc(privateRef, {
          uid,
          email: clampStr(email, 200, 'user@example.com'),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} | ${privatePath}`);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.data() as UserProfile);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function updateMonthlyBudget(uid: string, monthlyBudget: number): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      monthlyBudget: validAmount(monthlyBudget),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeTransactions(
  uid: string,
  onData: (items: ExpenseTransaction[]) => void
): Unsubscribe {
  const path = `users/${uid}/transactions`;
  const q = query(
    collection(db, 'users', uid, 'transactions'),
    where('ownerId', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: ExpenseTransaction[] = snap.docs
        .map((d) => ({
          ...(d.data() as Omit<ExpenseTransaction, 'id'>),
          id: d.id,
        }))
        .sort((a, b) => b.date.localeCompare(a.date));
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUpiAccounts(
  uid: string,
  onData: (items: UpiAccount[]) => void
): Unsubscribe {
  const path = `users/${uid}/upiAccounts`;
  const q = query(
    collection(db, 'users', uid, 'upiAccounts'),
    where('ownerId', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: UpiAccount[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<UpiAccount, 'id'>),
        id: d.id,
      }));
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeBudgets(
  uid: string,
  onData: (items: CategoryBudget[]) => void
): Unsubscribe {
  const path = `users/${uid}/budgets`;
  const q = query(
    collection(db, 'users', uid, 'budgets'),
    where('ownerId', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: CategoryBudget[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<CategoryBudget, 'id'>),
        id: d.id,
      }));
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface NewTransactionInput {
  merchant: string;
  amount: number;
  category: ExpenseCategory;
  paymentChannel: PaymentChannel;
  upiApp: UpiApp;
  upiRefId?: string;
  date: string;
  notes?: string;
  source: TransactionSource;
  lineItems?: string[];
}

function buildTransactionPayload(uid: string, input: NewTransactionInput) {
  return {
    ownerId: uid,
    merchant: clampStr(input.merchant, BLUEPRINT_LIMITS.merchantMax, 'Merchant'),
    amount: validAmount(input.amount),
    category: validCategory(input.category),
    paymentChannel: validChannel(input.paymentChannel),
    upiApp: validUpiApp(input.upiApp),
    upiRefId: clampStr(input.upiRefId ?? '', BLUEPRINT_LIMITS.upiRefIdMax, ''),
    date: validDate(input.date),
    notes: clampStr(input.notes ?? '', BLUEPRINT_LIMITS.notesMax, ''),
    source: input.source,
    lineItems: validLineItems(input.lineItems ?? []),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function addTransaction(uid: string, input: NewTransactionInput): Promise<string> {
  const id = makeDocId('tx');
  const path = `users/${uid}/transactions/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', id), buildTransactionPayload(uid, input));
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function batchAddTransactions(
  uid: string,
  inputs: NewTransactionInput[]
): Promise<number> {
  const path = `users/${uid}/transactions`;
  const bounded = inputs.slice(0, 50);
  if (bounded.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const item of bounded) {
      const id = makeDocId('tx');
      const ref = doc(db, 'users', uid, 'transactions', id);
      batch.set(ref, buildTransactionPayload(uid, item));
    }
    await batch.commit();
    return bounded.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateTransactionCategory(
  uid: string,
  txId: string,
  category: ExpenseCategory
): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', txId), {
      category: validCategory(category),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertUpiAccount(
  uid: string,
  provider: UpiProvider,
  upiHandle: string,
  bankName: string,
  existingId?: string
): Promise<string> {
  const id = existingId || `upi_${provider.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const path = `users/${uid}/upiAccounts/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'upiAccounts', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        upiHandle: clampStr(upiHandle, BLUEPRINT_LIMITS.upiHandleMax, 'user@upi'),
        bankName: clampStr(bankName, BLUEPRINT_LIMITS.bankNameMax, 'HDFC Bank'),
        connected: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        provider: validProvider(provider),
        upiHandle: clampStr(upiHandle, BLUEPRINT_LIMITS.upiHandleMax, 'user@upi'),
        bankName: clampStr(bankName, BLUEPRINT_LIMITS.bankNameMax, 'HDFC Bank'),
        connected: true,
        lastSyncedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setUpiConnectionStatus(
  uid: string,
  accountId: string,
  connected: boolean
): Promise<void> {
  const path = `users/${uid}/upiAccounts/${accountId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'upiAccounts', accountId), {
      connected,
      lastSyncedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markUpiAccountSynced(uid: string, accountId: string): Promise<void> {
  const path = `users/${uid}/upiAccounts/${accountId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'upiAccounts', accountId), {
      lastSyncedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function upsertCategoryBudget(
  uid: string,
  category: ExpenseCategory,
  monthlyLimit: number
): Promise<void> {
  const id = `cat_${category.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const path = `users/${uid}/budgets/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'budgets', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        monthlyLimit: validAmount(monthlyLimit),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        category: validCategory(category),
        monthlyLimit: validAmount(monthlyLimit),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function seedSampleWorkspace(
  uid: string,
  sampleTransactions: NewTransactionInput[],
  sampleAccounts: Array<{ provider: UpiProvider; upiHandle: string; bankName: string }>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    for (const acc of sampleAccounts.slice(0, 4)) {
      const id = `upi_${acc.provider.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      batch.set(doc(db, 'users', uid, 'upiAccounts', id), {
        ownerId: uid,
        provider: validProvider(acc.provider),
        upiHandle: clampStr(acc.upiHandle, BLUEPRINT_LIMITS.upiHandleMax, 'user@upi'),
        bankName: clampStr(acc.bankName, BLUEPRINT_LIMITS.bankNameMax, 'HDFC Bank'),
        connected: true,
        lastSyncedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const tx of sampleTransactions.slice(0, 10)) {
      const id = makeDocId('seed');
      batch.set(doc(db, 'users', uid, 'transactions', id), buildTransactionPayload(uid, tx));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
