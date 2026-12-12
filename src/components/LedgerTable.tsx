import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Search, Trash2 } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  formatINR,
  PAYMENT_CHANNELS,
  type ExpenseCategory,
  type ExpenseTransaction,
} from '../types';

interface LedgerTableProps {
  transactions: ExpenseTransaction[];
  onUpdateCategory: (txId: string, category: ExpenseCategory) => Promise<void> | void;
  onDelete: (txId: string) => Promise<void> | void;
  onOpenOfflineModal: () => void;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  transactions,
  onUpdateCategory,
  onDelete,
  onOpenOfflineModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;
      if (channelFilter !== 'ALL' && tx.paymentChannel !== channelFilter) return false;
      if (q) {
        const match =
          tx.merchant.toLowerCase().includes(q) ||
          tx.notes.toLowerCase().includes(q) ||
          tx.upiApp.toLowerCase().includes(q) ||
          tx.upiRefId.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [transactions, searchQuery, categoryFilter, channelFilter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, tx) => sum + tx.amount, 0),
    [filtered]
  );

  const exportCsv = () => {
    const header = ['Date', 'Merchant', 'Category', 'Channel', 'UPI App', 'Amount (INR)', 'Reference', 'Notes'];
    const rows = filtered.map((t) => [
      t.date,
      `"${t.merchant.replace(/"/g, '""')}"`,
      `"${t.category}"`,
      `"${t.paymentChannel}"`,
      `"${t.upiApp}"`,
      String(t.amount),
      `"${t.upiRefId}"`,
      `"${t.notes.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fintrack-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Transaction Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} · Total{' '}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                {formatINR(filteredTotal)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search merchant, UTR ref, or note..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            >
              <option value="ALL">All Categories</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Filter by payment channel"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            >
              <option value="ALL">All Channels</option>
              {PAYMENT_CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No matching expenses found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Sync your UPI apps, scan a paper receipt, or add an offline cash transaction to start
            building your ledger.
          </p>
          <button
            type="button"
            onClick={onOpenOfflineModal}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer"
          >
            Log First Expense
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-[12px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5 whitespace-nowrap">Date</th>
                <th className="py-3 px-4">Merchant & Details</th>
                <th className="py-3 px-4 whitespace-nowrap">Channel / App</th>
                <th className="py-3 px-4 whitespace-nowrap">Category</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((tx) => {
                const hasItems = tx.lineItems && tx.lineItems.length > 0;
                const isExpanded = expandedId === tx.id;
                return (
                  <React.Fragment key={tx.id}>
                    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {tx.date}
                      </td>
                      <td className="py-3 px-4 max-w-[280px]">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {tx.merchant}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {tx.notes || (tx.upiRefId ? `Ref ${tx.upiRefId}` : '—')}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <span>{tx.paymentChannel}</span>
                        <span className="text-slate-400 mx-1">·</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">{tx.upiApp}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <select
                          value={tx.category}
                          onChange={(e) =>
                            onUpdateCategory(tx.id, e.target.value as ExpenseCategory)
                          }
                          aria-label={`Category for ${tx.merchant}`}
                          className="text-xs font-medium bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-teal-600 cursor-pointer"
                        >
                          {EXPENSE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat} className="dark:bg-slate-900">
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {hasItems && (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : tx.id)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md transition-colors cursor-pointer"
                              title="View scanned receipt items"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDelete(tx.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md transition-colors cursor-pointer"
                            title="Delete transaction"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {hasItems && isExpanded && (
                      <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                        <td colSpan={6} className="px-5 py-3">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Scanned Receipt Line Items ({tx.lineItems.length})
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-mono">
                            {tx.lineItems.map((line, i) => (
                              <div key={i} className="truncate">
                                {line}
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
