import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Camera,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Smartphone,
  Sun,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import {
  addTransaction,
  batchAddTransactions,
  deleteTransaction,
  ensureUserProfile,
  markUpiAccountSynced,
  seedSampleWorkspace,
  setUpiConnectionStatus,
  subscribeBudgets,
  subscribeTransactions,
  subscribeUpiAccounts,
  subscribeUserProfile,
  updateMonthlyBudget,
  updateTransactionCategory,
  upsertCategoryBudget,
  upsertUpiAccount,
  type NewTransactionInput,
} from './services/firestoreService';
import { fetchAndNormalizeUpiFeed } from './services/upiSyncEngine';
import {
  DEMO_BUDGETS,
  DEMO_TRANSACTIONS,
  DEMO_UPI_ACCOUNTS,
  SEEDABLE_STARTER_TRANSACTIONS,
} from './data/demoData';
import {
  formatINR,
  type CategoryBudget,
  type ExpenseCategory,
  type ExpenseTransaction,
  type UpiAccount,
  type UpiProvider,
  type UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingWebsite } from './components/LandingWebsite';
import { ExpenseCharts } from './components/ExpenseCharts';
import { UpiSyncHub } from './components/UpiSyncHub';
import { ReceiptScanner } from './components/ReceiptScanner';
import { LedgerTable } from './components/LedgerTable';
import { AiAdvisorChat } from './components/AiAdvisorChat';
import { OfflineExpenseModal } from './components/OfflineExpenseModal';

type AppTab = 'overview' | 'upi' | 'scanner' | 'ledger' | 'advisor';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview & Graphs', icon: LayoutDashboard },
  { id: 'upi', label: 'UPI Sync Hub', icon: Smartphone },
  { id: 'scanner', label: 'Receipt OCR', icon: Camera },
  { id: 'ledger', label: 'Expense Ledger', icon: ListOrdered },
  { id: 'advisor', label: 'AI & Voice Coach', icon: MessageSquare },
];

function FintrackWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'website' | 'app'>('website');
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);

  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem('fintrack_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Cloud Firestore state (when signed in)
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cloudTransactions, setCloudTransactions] = useState<ExpenseTransaction[]>([]);
  const [cloudUpiAccounts, setCloudUpiAccounts] = useState<UpiAccount[]>([]);
  const [cloudBudgets, setCloudBudgets] = useState<CategoryBudget[]>([]);
  const [seedingCloud, setSeedingCloud] = useState(false);

  // Preview state (when exploring before sign-in)
  const [demoTransactions, setDemoTransactions] = useState<ExpenseTransaction[]>(DEMO_TRANSACTIONS);
  const [demoUpiAccounts, setDemoUpiAccounts] = useState<UpiAccount[]>(DEMO_UPI_ACCOUNTS);
  const [demoBudgets, setDemoBudgets] = useState<CategoryBudget[]>(DEMO_BUDGETS);
  const [demoMonthlyBudget, setDemoMonthlyBudget] = useState<number>(45000);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('fintrack_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setViewMode('app');
        await ensureUserProfile(
          nextUser.uid,
          nextUser.displayName || 'Fintrack User',
          nextUser.email || ''
        );
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setProfile(null);
      setCloudTransactions([]);
      setCloudUpiAccounts([]);
      setCloudBudgets([]);
      return;
    }

    const unsubProfile = subscribeUserProfile(user.uid, setProfile);
    const unsubTx = subscribeTransactions(user.uid, setCloudTransactions);
    const unsubUpi = subscribeUpiAccounts(user.uid, setCloudUpiAccounts);
    const unsubBudgets = subscribeBudgets(user.uid, setCloudBudgets);

    return () => {
      unsubProfile();
      unsubTx();
      unsubUpi();
      unsubBudgets();
    };
  }, [authReady, user]);

  const isCloud = Boolean(user);
  const transactions = isCloud ? cloudTransactions : demoTransactions;
  const upiAccounts = isCloud ? cloudUpiAccounts : demoUpiAccounts;
  const budgets = isCloud ? cloudBudgets : demoBudgets;
  const monthlyBudget = isCloud ? profile?.monthlyBudget ?? 45000 : demoMonthlyBudget;

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      setViewMode('app');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setViewMode('website');
  };

  // Unified data handlers (Firestore when signed in, local state in preview mode)
  const handleAddTransaction = async (input: NewTransactionInput) => {
    if (user) {
      await addTransaction(user.uid, input);
    } else {
      const localTx: ExpenseTransaction = {
        id: `demo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: 'demo',
        merchant: input.merchant,
        amount: input.amount,
        category: input.category,
        paymentChannel: input.paymentChannel,
        upiApp: input.upiApp,
        upiRefId: input.upiRefId || '',
        date: input.date,
        notes: input.notes || '',
        source: input.source,
        lineItems: input.lineItems || [],
      };
      setDemoTransactions((prev) => [localTx, ...prev]);
    }
  };

  const handleBatchAddTransactions = async (inputs: NewTransactionInput[]) => {
    if (user) {
      return batchAddTransactions(user.uid, inputs);
    }
    const created: ExpenseTransaction[] = inputs.map((input, idx) => ({
      id: `demo_${Date.now()}_${idx}`,
      ownerId: 'demo',
      merchant: input.merchant,
      amount: input.amount,
      category: input.category,
      paymentChannel: input.paymentChannel,
      upiApp: input.upiApp,
      upiRefId: input.upiRefId || '',
      date: input.date,
      notes: input.notes || '',
      source: input.source,
      lineItems: input.lineItems || [],
    }));
    setDemoTransactions((prev) => [...created, ...prev]);
    return created.length;
  };

  const handleUpdateCategory = async (txId: string, category: ExpenseCategory) => {
    if (user) {
      await updateTransactionCategory(user.uid, txId, category);
    } else {
      setDemoTransactions((prev) =>
        prev.map((t) => (t.id === txId ? { ...t, category } : t))
      );
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (user) {
      await deleteTransaction(user.uid, txId);
    } else {
      setDemoTransactions((prev) => prev.filter((t) => t.id !== txId));
    }
  };

  const handleConnectUpi = async (
    provider: UpiProvider,
    upiHandle: string,
    bankName: string,
    existingId?: string
  ) => {
    if (user) {
      await upsertUpiAccount(user.uid, provider, upiHandle, bankName, existingId);
    } else {
      const id = existingId || `upi_${provider.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      setDemoUpiAccounts((prev) => {
        const exists = prev.some((a) => a.id === id);
        if (exists) {
          return prev.map((a) =>
            a.id === id ? { ...a, upiHandle, bankName, connected: true } : a
          );
        }
        return [
          ...prev,
          { id, ownerId: 'demo', provider, upiHandle, bankName, connected: true },
        ];
      });
    }
  };

  const handleToggleUpi = async (accountId: string, connected: boolean) => {
    if (user) {
      await setUpiConnectionStatus(user.uid, accountId, connected);
    } else {
      setDemoUpiAccounts((prev) =>
        prev.map((a) => (a.id === accountId ? { ...a, connected } : a))
      );
    }
  };

  const handleSyncConnectedFeeds = async () => {
    const existingRefs = new Set(
      transactions.map((t) => t.upiRefId).filter((r) => Boolean(r))
    );
    const { normalized, syncedProviders } = fetchAndNormalizeUpiFeed(upiAccounts, existingRefs);
    if (normalized.length > 0) {
      await handleBatchAddTransactions(normalized);
    }
    if (user) {
      for (const acc of upiAccounts.filter((a) => a.connected)) {
        await markUpiAccountSynced(user.uid, acc.id);
      }
    }
    return { addedCount: normalized.length, providers: syncedProviders };
  };

  const handleUpdateMonthlyBudget = async (amount: number) => {
    if (user) {
      await updateMonthlyBudget(user.uid, amount);
    } else {
      setDemoMonthlyBudget(amount);
    }
  };

  const handleUpdateCategoryBudget = async (category: ExpenseCategory, limit: number) => {
    if (user) {
      await upsertCategoryBudget(user.uid, category, limit);
    } else {
      const id = `cat_${category.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      setDemoBudgets((prev) => {
        const exists = prev.some((b) => b.id === id);
        if (exists) {
          return prev.map((b) => (b.id === id ? { ...b, monthlyLimit: limit } : b));
        }
        return [...prev, { id, ownerId: 'demo', category, monthlyLimit: limit }];
      });
    }
  };

  const handleSeedCloudSample = async () => {
    if (!user || seedingCloud) return;
    setSeedingCloud(true);
    try {
      await seedSampleWorkspace(
        user.uid,
        SEEDABLE_STARTER_TRANSACTIONS,
        DEMO_UPI_ACCOUNTS.slice(0, 3).map((a) => ({
          provider: a.provider,
          upiHandle: a.upiHandle,
          bankName: a.bankName,
        }))
      );
    } finally {
      setSeedingCloud(false);
    }
  };

  // KPI computations
  const kpis = useMemo(() => {
    const now = new Date();
    const monthPrefix = now.toISOString().slice(0, 7);
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const weekIso = weekAgo.toISOString().slice(0, 10);

    const monthTxs = transactions.filter((t) => t.date.startsWith(monthPrefix));
    const weekTxs = transactions.filter((t) => t.date >= weekIso);

    const monthSpend = monthTxs.reduce((s, t) => s + t.amount, 0);
    const weekSpend = weekTxs.reduce((s, t) => s + t.amount, 0);
    const upiSpend = monthTxs
      .filter((t) => t.paymentChannel === 'UPI')
      .reduce((s, t) => s + t.amount, 0);
    const offlineAndReceipt = monthTxs
      .filter((t) => t.paymentChannel === 'Offline Cash' || t.paymentChannel === 'Receipt Scan')
      .reduce((s, t) => s + t.amount, 0);

    return {
      monthSpend,
      weekSpend,
      upiSpend,
      offlineAndReceipt,
      remaining: monthlyBudget - monthSpend,
      connectedUpiCount: upiAccounts.filter((a) => a.connected).length,
    };
  }, [transactions, monthlyBudget, upiAccounts]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FA] dark:bg-[#0B1120] text-slate-600 dark:text-slate-300 text-sm">
        Loading Fintrack AI...
      </div>
    );
  }

  if (viewMode === 'website' && !user) {
    return (
      <>
        {authError && (
          <div className="bg-rose-600 text-white text-xs text-center py-2 px-4">
            {authError}
          </div>
        )}
        <LandingWebsite
          onLaunchDemo={() => setViewMode('app')}
          onSignIn={handleSignIn}
          authBusy={authBusy}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
        />
      </>
    );
  }

  const activeNavTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 justify-between">
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (!user) setViewMode('website');
                else setActiveTab('overview');
              }}
              className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap cursor-pointer"
            >
              Fintrack AI
            </button>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account & Theme Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {user ? (
            <div className="space-y-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {user.displayName || 'Fintrack User'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Preview mode · Sign in to save across devices
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="w-full px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
              >
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('website')}
                className="w-full px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Back to Website
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-lg font-bold text-slate-900 dark:text-white whitespace-nowrap">
              Fintrack AI
            </span>
            <span className="hidden lg:inline text-sm text-slate-400">Fintrack AI</span>
            <span className="hidden lg:inline text-slate-300 dark:text-slate-700">/</span>
            <h1 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
              {activeNavTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label="Toggle color theme"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('scanner')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan Receipt</span>
            </button>

            <button
              type="button"
              onClick={() => setOfflineModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Offline Expense</span>
            </button>
          </div>
        </header>

        {/* Mobile Tab Strip (<=15% viewport height) */}
        <div className="lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {!user && (
            <div className="px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                You are exploring the interactive preview ledger. Sign in with Google to persist
                your UPI syncs, receipts, and budgets to your private cloud account.
              </span>
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="px-3.5 py-1.5 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 rounded-lg whitespace-nowrap cursor-pointer"
              >
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
            </div>
          )}

          {user && transactions.length === 0 && activeTab === 'overview' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Welcome to your Fintrack AI cloud ledger
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Connect your UPI apps, scan a bill receipt, add an offline cash spend, or load 10
                  starter entries to explore the charts right away.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSeedCloudSample}
                  disabled={seedingCloud}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {seedingCloud ? 'Loading...' : 'Load 10 Sample Entries'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('upi')}
                  className="px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Connect UPI Apps
                </button>
              </div>
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4 KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    This Month Spend
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(kpis.monthSpend)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Budget {formatINR(monthlyBudget)} ·{' '}
                    <span
                      className={
                        kpis.remaining >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {kpis.remaining >= 0
                        ? `${formatINR(kpis.remaining)} left`
                        : `${formatINR(Math.abs(kpis.remaining))} over`}
                    </span>
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Last 7 Days Spend
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(kpis.weekSpend)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Daily avg {formatINR(Math.round(kpis.weekSpend / 7))}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    UPI App Volume (Month)
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(kpis.upiSpend)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {kpis.connectedUpiCount} connected UPI apps
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Offline Cash & Scanned Bills
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(kpis.offlineAndReceipt)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Manual cash + OCR bill scans
                  </p>
                </div>
              </div>

              {/* Weekly & Monthly Graphical Expense Charts */}
              <ExpenseCharts
                transactions={transactions}
                budgets={budgets}
                monthlyBudget={monthlyBudget}
              />

              {/* Quick Recent Ledger Preview */}
              <LedgerTable
                transactions={transactions.slice(0, 12)}
                onUpdateCategory={handleUpdateCategory}
                onDelete={handleDeleteTransaction}
                onOpenOfflineModal={() => setOfflineModalOpen(true)}
              />
            </div>
          )}

          {activeTab === 'upi' && (
            <UpiSyncHub
              accounts={upiAccounts}
              onConnectOrUpdate={handleConnectUpi}
              onToggleConnection={handleToggleUpi}
              onSyncConnectedFeeds={handleSyncConnectedFeeds}
              onImportParsedTransactions={handleBatchAddTransactions}
            />
          )}

          {activeTab === 'scanner' && (
            <ReceiptScanner onSaveTransaction={handleAddTransaction} />
          )}

          {activeTab === 'ledger' && (
            <LedgerTable
              transactions={transactions}
              onUpdateCategory={handleUpdateCategory}
              onDelete={handleDeleteTransaction}
              onOpenOfflineModal={() => setOfflineModalOpen(true)}
            />
          )}

          {activeTab === 'advisor' && (
            <AiAdvisorChat
              transactions={transactions}
              budgets={budgets}
              monthlyBudget={monthlyBudget}
              onUpdateMonthlyBudget={handleUpdateMonthlyBudget}
              onUpdateCategoryBudget={handleUpdateCategoryBudget}
            />
          )}
        </main>
      </div>

      <OfflineExpenseModal
        open={offlineModalOpen}
        onClose={() => setOfflineModalOpen(false)}
        onSubmit={handleAddTransaction}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FintrackWorkspace />
    </ErrorBoundary>
  );
}
