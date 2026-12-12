import React, { useMemo, useState } from 'react';
import {
  CATEGORY_COLORS,
  formatINR,
  type CategoryBudget,
  type ExpenseCategory,
  type ExpenseTransaction,
} from '../types';

interface ExpenseChartsProps {
  transactions: ExpenseTransaction[];
  budgets: CategoryBudget[];
  monthlyBudget: number;
}

type ChartPeriod = 'weekly' | 'monthly';

export const ExpenseCharts: React.FC<ExpenseChartsProps> = ({
  transactions,
  budgets,
  monthlyBudget,
}) => {
  const [period, setPeriod] = useState<ChartPeriod>('weekly');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Weekly data: Last 7 days + Last 6 weeks rollup toggle
  const [weeklyMode, setWeeklyMode] = useState<'daily7' | 'weeks6'>('daily7');

  const weeklyDailyBars = useMemo(() => {
    const today = new Date();
    const bars: Array<{
      label: string;
      subLabel: string;
      upi: number;
      cash: number;
      receipt: number;
      total: number;
    }> = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const dayName = d.toLocaleDateString('en-IN', { weekday: 'short' });
      const dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

      let upi = 0;
      let cash = 0;
      let receipt = 0;
      for (const tx of transactions) {
        if (tx.date === iso) {
          if (tx.paymentChannel === 'UPI') upi += tx.amount;
          else if (tx.paymentChannel === 'Offline Cash') cash += tx.amount;
          else receipt += tx.amount;
        }
      }
      bars.push({
        label: dayName,
        subLabel: dateStr,
        upi,
        cash,
        receipt,
        total: upi + cash + receipt,
      });
    }
    return bars;
  }, [transactions]);

  const weeklySixWeeksBars = useMemo(() => {
    const today = new Date();
    const bars: Array<{
      label: string;
      subLabel: string;
      upi: number;
      cash: number;
      receipt: number;
      total: number;
    }> = [];

    for (let w = 5; w >= 0; w--) {
      const end = new Date(today);
      end.setDate(today.getDate() - w * 7);
      const start = new Date(end);
      start.setDate(end.getDate() - 6);
      const startIso = start.toISOString().slice(0, 10);
      const endIso = end.toISOString().slice(0, 10);

      let upi = 0;
      let cash = 0;
      let receipt = 0;
      for (const tx of transactions) {
        if (tx.date >= startIso && tx.date <= endIso) {
          if (tx.paymentChannel === 'UPI') upi += tx.amount;
          else if (tx.paymentChannel === 'Offline Cash') cash += tx.amount;
          else receipt += tx.amount;
        }
      }

      bars.push({
        label: w === 0 ? 'This Wk' : `W-${w}`,
        subLabel: `${start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`,
        upi,
        cash,
        receipt,
        total: upi + cash + receipt,
      });
    }
    return bars;
  }, [transactions]);

  const monthlyBars = useMemo(() => {
    const today = new Date();
    const bars: Array<{
      label: string;
      subLabel: string;
      upi: number;
      cash: number;
      receipt: number;
      total: number;
    }> = [];

    for (let m = 5; m >= 0; m--) {
      const d = new Date(today.getFullYear(), today.getMonth() - m, 1);
      const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = d.toLocaleDateString('en-IN', { month: 'short' });
      const yearLabel = d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

      let upi = 0;
      let cash = 0;
      let receipt = 0;
      for (const tx of transactions) {
        if (tx.date.startsWith(yearMonth)) {
          if (tx.paymentChannel === 'UPI') upi += tx.amount;
          else if (tx.paymentChannel === 'Offline Cash') cash += tx.amount;
          else receipt += tx.amount;
        }
      }

      bars.push({
        label: monthLabel,
        subLabel: yearLabel,
        upi,
        cash,
        receipt,
        total: upi + cash + receipt,
      });
    }
    return bars;
  }, [transactions]);

  const activeBars =
    period === 'weekly'
      ? weeklyMode === 'daily7'
        ? weeklyDailyBars
        : weeklySixWeeksBars
      : monthlyBars;

  const maxBarValue = useMemo(() => {
    const peak = Math.max(...activeBars.map((b) => b.total), 100);
    const withBudget = period === 'monthly' ? Math.max(peak, monthlyBudget) : peak;
    return Math.ceil(withBudget * 1.12);
  }, [activeBars, period, monthlyBudget]);

  // Category & UPI App breakdowns for active month (or last 30 days)
  const categoryStats = useMemo(() => {
    const currentMonthPrefix = new Date().toISOString().slice(0, 7);
    const monthTxs = transactions.filter((t) => t.date.startsWith(currentMonthPrefix));
    const sourceTxs = monthTxs.length > 0 ? monthTxs : transactions;

    const map = new Map<ExpenseCategory, number>();
    let total = 0;
    for (const tx of sourceTxs) {
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
      total += tx.amount;
    }

    const budgetMap = new Map<ExpenseCategory, number>();
    for (const b of budgets) {
      budgetMap.set(b.category, b.monthlyLimit);
    }

    const sorted = Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        share: total > 0 ? (amount / total) * 100 : 0,
        color: CATEGORY_COLORS[category] || '#64748B',
        limit: budgetMap.get(category),
      }))
      .sort((a, b) => b.amount - a.amount);

    return { sorted, total };
  }, [transactions, budgets]);

  const upiAppBreakdown = useMemo(() => {
    const currentMonthPrefix = new Date().toISOString().slice(0, 7);
    const monthTxs = transactions.filter((t) => t.date.startsWith(currentMonthPrefix));
    const sourceTxs = monthTxs.length > 0 ? monthTxs : transactions;

    const map = new Map<string, { amount: number; count: number }>();
    let total = 0;
    for (const tx of sourceTxs) {
      const key = tx.upiApp || tx.paymentChannel;
      const prev = map.get(key) ?? { amount: 0, count: 0 };
      map.set(key, { amount: prev.amount + tx.amount, count: prev.count + 1 });
      total += tx.amount;
    }

    return Array.from(map.entries())
      .map(([app, info]) => ({
        app,
        amount: info.amount,
        count: info.count,
        share: total > 0 ? (info.amount / total) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [transactions]);

  // SVG Donut ring geometry
  const donutSegments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return categoryStats.sorted.slice(0, 6).map((item) => {
      const dash = (item.share / 100) * circumference;
      const segment = {
        ...item,
        dashArray: `${dash} ${circumference - dash}`,
        dashOffset: -offset,
      };
      offset += dash;
      return segment;
    });
  }, [categoryStats]);

  const chartHeight = 220;
  const budgetLineY =
    period === 'monthly'
      ? chartHeight - (Math.min(monthlyBudget, maxBarValue) / maxBarValue) * chartHeight
      : null;

  return (
    <div className="space-y-6">
      {/* Main Interactive Bar Chart Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {period === 'weekly' ? 'Weekly Expense Graph' : 'Monthly Expense Graph'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Stacked by UPI apps, offline cash, and scanned receipts
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {period === 'weekly' && (
              <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setWeeklyMode('daily7')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    weeklyMode === 'daily7'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => setWeeklyMode('weeks6')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    weeklyMode === 'weeks6'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  6-Week Trend
                </button>
              </div>
            )}

            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setPeriod('weekly');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  period === 'weekly'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => {
                  setPeriod('monthly');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  period === 'monthly'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-5">
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-teal-600" />
              UPI Payments
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
              Offline Cash
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-600" />
              Receipt & Card
            </span>
            {period === 'monthly' && (
              <span className="inline-flex items-center gap-2">
                <span className="w-4 border-t border-dashed border-rose-500" />
                Monthly Budget ({formatINR(monthlyBudget)})
              </span>
            )}
          </div>

          {hoveredIdx !== null && activeBars[hoveredIdx] && (
            <div className="font-mono text-xs text-slate-900 dark:text-white tabular-nums">
              {activeBars[hoveredIdx].subLabel}:{' '}
              <span className="font-semibold">{formatINR(activeBars[hoveredIdx].total)}</span>
              {' · '}UPI {formatINR(activeBars[hoveredIdx].upi)}
              {' · '}Cash {formatINR(activeBars[hoveredIdx].cash)}
            </div>
          )}
        </div>

        {/* Bar Chart Canvas */}
        <div className="relative pt-4">
          <div className="flex">
            {/* Y-axis labels */}
            <div className="w-16 pr-3 flex flex-col justify-between text-right font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums h-[220px] shrink-0">
              <span>{formatINR(maxBarValue)}</span>
              <span>{formatINR(Math.round(maxBarValue * 0.66))}</span>
              <span>{formatINR(Math.round(maxBarValue * 0.33))}</span>
              <span>₹0</span>
            </div>

            {/* Gridlines + Bars */}
            <div className="relative flex-1 h-[220px] border-b border-slate-200 dark:border-slate-800">
              {/* Horizontal gridlines */}
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                <div className="border-t border-dashed border-slate-100 dark:border-slate-800/80" />
                <div className="border-t border-dashed border-slate-100 dark:border-slate-800/80" />
                <div className="border-t border-dashed border-slate-100 dark:border-slate-800/80" />
                <div />
              </div>

              {/* Budget reference line */}
              {budgetLineY !== null && (
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-rose-500/80 pointer-events-none z-10"
                  style={{ top: `${budgetLineY}px` }}
                />
              )}

              <div className="relative z-20 h-full grid grid-flow-col auto-cols-fr gap-2 sm:gap-4 items-end px-1 sm:px-3">
                {activeBars.map((bar, idx) => {
                  const upiH = (bar.upi / maxBarValue) * chartHeight;
                  const cashH = (bar.cash / maxBarValue) * chartHeight;
                  const receiptH = (bar.receipt / maxBarValue) * chartHeight;
                  const isHovered = hoveredIdx === idx;

                  return (
                    <div
                      key={`${bar.label}-${bar.subLabel}`}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => setHoveredIdx(isHovered ? null : idx)}
                      className="h-full flex flex-col justify-end items-center group cursor-pointer"
                    >
                      <div
                        className={`mb-1.5 font-mono text-[11px] tabular-nums transition-opacity ${
                          isHovered || bar.total > 0
                            ? 'text-slate-700 dark:text-slate-200 opacity-100'
                            : 'opacity-0'
                        }`}
                      >
                        {bar.total > 0 ? formatINR(bar.total) : ''}
                      </div>
                      <div
                        className={`w-full max-w-[44px] flex flex-col-reverse rounded-t-md overflow-hidden transition-transform duration-150 ${
                          isHovered ? 'scale-x-105 brightness-105' : ''
                        }`}
                      >
                        {bar.upi > 0 && (
                          <div
                            style={{ height: `${Math.max(upiH, 2)}px` }}
                            className="w-full bg-teal-600"
                            title={`UPI: ${formatINR(bar.upi)}`}
                          />
                        )}
                        {bar.cash > 0 && (
                          <div
                            style={{ height: `${Math.max(cashH, 2)}px` }}
                            className="w-full bg-amber-500"
                            title={`Offline Cash: ${formatINR(bar.cash)}`}
                          />
                        )}
                        {bar.receipt > 0 && (
                          <div
                            style={{ height: `${Math.max(receiptH, 2)}px` }}
                            className="w-full bg-sky-600"
                            title={`Receipt / Card: ${formatINR(bar.receipt)}`}
                          />
                        )}
                        {bar.total === 0 && (
                          <div className="w-full h-[2px] bg-slate-200 dark:bg-slate-800" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* X-axis labels */}
          <div className="flex mt-2.5">
            <div className="w-16 shrink-0" />
            <div className="flex-1 grid grid-flow-col auto-cols-fr gap-2 sm:gap-4 px-1 sm:px-3 text-center">
              {activeBars.map((bar) => (
                <div key={`lbl-${bar.label}-${bar.subLabel}`} className="min-w-0">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                    {bar.label}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                    {bar.subLabel}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Category Distribution & UPI App Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown Donut + Budget Progress */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Category Breakdown
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Current month spend vs category limits
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatINR(categoryStats.total)}
            </span>
          </div>

          {categoryStats.sorted.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              No transactions logged yet. Sync UPI apps, log cash, or scan a receipt to view category splits.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-4 flex justify-center">
                <div className="relative w-36 h-36">
                  <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                    <circle
                      cx="70"
                      cy="70"
                      r="56"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="16"
                      className="text-slate-100 dark:text-slate-800"
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.category}
                        cx="70"
                        cy="70"
                        r="56"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Categories</span>
                    <span className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                      {categoryStats.sorted.length}
                    </span>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-8 space-y-3">
                {categoryStats.sorted.slice(0, 6).map((item) => {
                  const pctOfLimit = item.limit
                    ? Math.min(100, Math.round((item.amount / item.limit) * 100))
                    : Math.round(item.share);
                  const overLimit = Boolean(item.limit && item.amount > item.limit);

                  return (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {item.category}
                          </span>
                        </div>
                        <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                          <span className="font-semibold">{formatINR(item.amount)}</span>
                          {item.limit ? (
                            <span className={overLimit ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>
                              {' '}
                              / {formatINR(item.limit)} {overLimit ? '(Over)' : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400"> · {item.share.toFixed(0)}%</span>
                          )}
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pctOfLimit}%`,
                            backgroundColor: overLimit ? '#DC2626' : item.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* UPI App & Payment Rail Split */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="mb-5">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Spend by UPI App & Channel
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Where your transactions originate
            </p>
          </div>

          {upiAppBreakdown.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              No payment channels recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upiAppBreakdown.map((row) => (
                <div key={row.app} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {row.app}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {row.count} {row.count === 1 ? 'transaction' : 'transactions'} · {row.share.toFixed(1)}% share
                    </p>
                  </div>
                  <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatINR(row.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
