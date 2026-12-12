import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_CHANNELS,
  UPI_APPS,
  type ExpenseCategory,
  type PaymentChannel,
  type UpiApp,
} from '../types';
import type { NewTransactionInput } from '../services/firestoreService';

interface OfflineExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: NewTransactionInput) => Promise<void>;
}

export const OfflineExpenseModal: React.FC<OfflineExpenseModalProps> = ({
  open,
  onClose,
  onSubmit,
}) => {
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('Offline Cash');
  const [upiApp, setUpiApp] = useState<UpiApp>('Cash');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [categorizing, setCategorizing] = useState(false);
  const [catHint, setCatHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleAutoCategorize = async () => {
    if (!merchant.trim()) return;
    setCategorizing(true);
    setCatHint(null);
    try {
      const resp = await fetch('/api/ai/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ merchant: merchant.trim(), notes }),
      });
      const data = await resp.json();
      if (resp.ok && data.category) {
        setCategory(data.category as ExpenseCategory);
        if (data.reason) setCatHint(data.reason);
      }
    } finally {
      setCategorizing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!merchant.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setError('Enter a valid merchant name and positive rupee amount.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        merchant: merchant.trim(),
        amount: numeric,
        category,
        paymentChannel,
        upiApp: paymentChannel === 'Offline Cash' ? 'Cash' : upiApp,
        upiRefId: '',
        date,
        notes: notes.trim() || (paymentChannel === 'Offline Cash' ? 'Offline cash expense' : ''),
        source: 'offline_manual',
        lineItems: [],
      });
      setMerchant('');
      setAmount('');
      setNotes('');
      setCatHint(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Add Offline or Manual Expense
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record cash spends, local vendor payments, or manual entries
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Merchant / Description
              </label>
              <button
                type="button"
                onClick={handleAutoCategorize}
                disabled={categorizing || merchant.trim().length < 2}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>{categorizing ? 'Categorizing...' : 'Auto-Categorize'}</span>
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={120}
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="e.g., Auto rickshaw to Koramangala, Fresh veggies"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
            />
            {catHint && (
              <p className="mt-1 text-[11px] text-teal-700 dark:text-teal-400">{catHint}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount (INR ₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="250"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Mode
              </label>
              <select
                value={paymentChannel}
                onChange={(e) => {
                  const ch = e.target.value as PaymentChannel;
                  setPaymentChannel(ch);
                  if (ch === 'Offline Cash') setUpiApp('Cash');
                  else if (ch === 'Card') setUpiApp('Card');
                  else setUpiApp('GPay');
                }}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
              >
                {PAYMENT_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {paymentChannel === 'UPI' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                UPI App
              </label>
              <select
                value={upiApp}
                onChange={(e) => setUpiApp(e.target.value as UpiApp)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
              >
                {UPI_APPS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Cash wallet, split with roommate, etc."
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
