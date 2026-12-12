import React, { useState } from 'react';
import { Check, FileSpreadsheet, Link2, RefreshCw, Unlink } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  formatINR,
  UPI_BRAND_META,
  type ExpenseCategory,
  type ParsedUpiItem,
  type UpiAccount,
  type UpiApp,
  type UpiProvider,
} from '../types';
import type { NewTransactionInput } from '../services/firestoreService';

interface UpiSyncHubProps {
  accounts: UpiAccount[];
  onConnectOrUpdate: (
    provider: UpiProvider,
    upiHandle: string,
    bankName: string,
    existingId?: string
  ) => Promise<void>;
  onToggleConnection: (accountId: string, connected: boolean) => Promise<void>;
  onSyncConnectedFeeds: () => Promise<{ addedCount: number; providers: string[] }>;
  onImportParsedTransactions: (items: NewTransactionInput[]) => Promise<number>;
}

const SUPPORTED_UPI_APPS: UpiProvider[] = [
  'GPay',
  'PhonePe',
  'Paytm',
  'BHIM',
  'Amazon Pay',
  'CRED',
];

const SAMPLE_SMS_TEXT = `Rs 420.00 debited from HDFC Bank a/c XX4192 via GPay UPI to ZOMATO*ORDER on 11-12-2026. UPI Ref: 634618290112.
Sent Rs.1,180.00 via PhonePe to SWIGGY*INSTAMART on 10-12-2026 Ref No 634519082311.
Paid Rs 325.00 to UBER INDIA SYSTEMS via Paytm UPI. UTR 634490128371 on 09-12-2026.
Rs 1,450 debited via CRED UPI to AIRTEL*FIBERBROADBAND Ref 634388192011 on 08-12-2026.`;

export const UpiSyncHub: React.FC<UpiSyncHubProps> = ({
  accounts,
  onConnectOrUpdate,
  onToggleConnection,
  onSyncConnectedFeeds,
  onImportParsedTransactions,
}) => {
  const [editingProvider, setEditingProvider] = useState<UpiProvider | null>(null);
  const [handleInput, setHandleInput] = useState('');
  const [bankInput, setBankInput] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  // SMS / CSV AI Importer state
  const [rawText, setRawText] = useState('');
  const [defaultApp, setDefaultApp] = useState<UpiApp>('GPay');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedUpiItem[]>([]);
  const [importing, setImporting] = useState(false);

  const accountByProvider = new Map<UpiProvider, UpiAccount>();
  for (const acc of accounts) {
    accountByProvider.set(acc.provider, acc);
  }

  const openConnectEditor = (provider: UpiProvider) => {
    const existing = accountByProvider.get(provider);
    const meta = UPI_BRAND_META[provider];
    setEditingProvider(provider);
    setHandleInput(existing?.upiHandle || `user${meta.handleSuffix}`);
    setBankInput(existing?.bankName || meta.defaultBank);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProvider || !handleInput.trim() || !bankInput.trim()) return;
    setSavingAccount(true);
    try {
      const existing = accountByProvider.get(editingProvider);
      await onConnectOrUpdate(
        editingProvider,
        handleInput.trim(),
        bankInput.trim(),
        existing?.id
      );
      setEditingProvider(null);
    } finally {
      setSavingAccount(false);
    }
  };

  const handleRunSync = async () => {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await onSyncConnectedFeeds();
      if (res.providers.length === 0) {
        setSyncBanner('Connect at least one UPI app below before syncing.');
      } else if (res.addedCount === 0) {
        setSyncBanner(`Checked ${res.providers.join(', ')} — your ledger is already up to date.`);
      } else {
        setSyncBanner(
          `Synced & categorized ${res.addedCount} new UPI ${
            res.addedCount === 1 ? 'transaction' : 'transactions'
          } from ${res.providers.join(', ')}.`
        );
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleParseStatement = async () => {
    if (!rawText.trim()) return;
    setParsing(true);
    setParseError(null);
    try {
      const resp = await fetch('/api/ai/parse-upi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText, defaultApp }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not parse UPI history.');
      }
      setParsedRows(data.transactions || []);
      if ((data.transactions || []).length === 0) {
        setParseError('No debit expenses were detected in that text. Try pasting SMS alerts or CSV rows.');
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse UPI text.');
    } finally {
      setParsing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result.slice(0, 39000));
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    try {
      const inputs: NewTransactionInput[] = parsedRows.map((r) => ({
        merchant: r.merchant,
        amount: Number(r.amount) || 1,
        category: r.category,
        paymentChannel: 'UPI',
        upiApp: r.upiApp,
        upiRefId: r.upiRefId || '',
        date: r.date,
        notes: r.notes || 'Imported from UPI statement',
        source: 'statement_import',
        lineItems: [],
      }));
      const count = await onImportParsedTransactions(inputs);
      setParsedRows([]);
      setRawText('');
      setSyncBanner(`Imported ${count} parsed UPI transactions into your ledger.`);
    } finally {
      setImporting(false);
    }
  };

  const connectedCount = accounts.filter((a) => a.connected && SUPPORTED_UPI_APPS.includes(a.provider)).length;

  return (
    <div className="space-y-6">
      {/* Connected UPI Apps Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              UPI Apps & Handles
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {connectedCount} of {SUPPORTED_UPI_APPS.length} UPI apps connected · Automatic UTR deduplication
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing UPI Feeds...' : 'Sync Connected UPI Apps'}</span>
          </button>
        </div>

        {syncBanner && (
          <div className="px-4 py-3 text-xs font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 rounded-lg">
            {syncBanner}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SUPPORTED_UPI_APPS.map((provider) => {
            const acc = accountByProvider.get(provider);
            const isConnected = Boolean(acc?.connected);
            const meta = UPI_BRAND_META[provider];

            return (
              <div
                key={provider}
                className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col justify-between gap-4 bg-slate-50/50 dark:bg-slate-950/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: meta.accent }}
                      />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {provider}
                      </h3>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-400 truncate">
                      {acc ? acc.upiHandle : `Not linked (${meta.handleSuffix})`}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-0.5">
                      {acc ? acc.bankName : meta.defaultBank}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      isConnected
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {isConnected ? 'Connected' : 'Disconnected'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openConnectEditor(provider)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{acc ? 'Edit Handle' : 'Connect'}</span>
                  </button>
                  {acc && (
                    <button
                      type="button"
                      onClick={() => onToggleConnection(acc.id, !isConnected)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>{isConnected ? 'Disconnect' : 'Reconnect'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Inline Handle Editor */}
        {editingProvider && (
          <form
            onSubmit={handleSaveAccount}
            className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {editingProvider} UPI ID / Handle
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={handleInput}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="name@okaxis"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Linked Bank Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={bankInput}
                onChange={(e) => setBankInput(e.target.value)}
                placeholder="HDFC Bank"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-4 flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => setEditingProvider(null)}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAccount}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingAccount ? 'Saving...' : 'Save & Connect'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* UPI SMS & Statement AI Importer */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Import UPI SMS Alerts or Bank CSV
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Paste raw bank SMS notifications or upload a CSV statement—AI normalizes merchants, UTRs, and categories
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_SMS_TEXT)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Load Sample UPI Alerts
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Upload CSV / TXT</span>
              <input
                type="file"
                accept=".csv,.txt,.tsv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <textarea
          rows={4}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste bank UPI debit SMS messages or CSV rows here..."
          className="w-full p-3.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Fallback UPI App:</span>
            <select
              value={defaultApp}
              onChange={(e) => setDefaultApp(e.target.value as UpiApp)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-white"
            >
              <option value="GPay">GPay</option>
              <option value="PhonePe">PhonePe</option>
              <option value="Paytm">Paytm</option>
              <option value="BHIM">BHIM</option>
              <option value="Amazon Pay">Amazon Pay</option>
              <option value="CRED">CRED</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleParseStatement}
            disabled={parsing || !rawText.trim()}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {parsing ? 'Parsing & Categorizing...' : 'Parse & Categorize'}
          </button>
        </div>

        {parseError && (
          <div className="p-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg">
            {parseError}
          </div>
        )}

        {parsedRows.length > 0 && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Extracted {parsedRows.length} UPI transactions — review before saving
              </span>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importing}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {importing ? 'Saving...' : `Save All ${parsedRows.length} to Ledger`}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-3">Merchant</th>
                    <th className="py-2.5 px-3">UPI App</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parsedRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{row.date}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {row.merchant}
                        {row.upiRefId && (
                          <span className="block text-[11px] font-mono text-slate-400">
                            {row.upiRefId}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{row.upiApp}</td>
                      <td className="py-2.5 px-3">
                        <select
                          value={row.category}
                          onChange={(e) => {
                            const updated = [...parsedRows];
                            updated[idx] = { ...row, category: e.target.value as ExpenseCategory };
                            setParsedRows(updated);
                          }}
                          className="px-2 py-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c} className="dark:bg-slate-900">
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatINR(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
