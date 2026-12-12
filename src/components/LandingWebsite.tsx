import React from 'react';
import { ArrowRight, Camera, Mic, ShieldCheck, Smartphone, TrendingUp, Wallet } from 'lucide-react';
import { formatINR } from '../types';

interface LandingWebsiteProps {
  onLaunchDemo: () => void;
  onSignIn: () => void;
  authBusy: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const LandingWebsite: React.FC<LandingWebsiteProps> = ({
  onLaunchDemo,
  onSignIn,
  authBusy,
  isDark,
  onToggleTheme,
}) => {
  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#F6F8FA]/90 dark:bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Fintrack AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#capabilities"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              UPI Sync
            </a>
            <a
              href="#analytics"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </a>
            <a
              href="#scanner"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Receipt OCR
            </a>
            <a
              href="#advisor"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              AI Advisor
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLaunchDemo}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch App
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <p className="text-sm font-medium text-teal-700 dark:text-teal-400">
                  Unified Personal Expense Ledger · India (INR)
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
                  Every UPI payment, cash spend, and paper bill in one clear ledger.
                </h1>
                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Fintrack AI connects your GPay, PhonePe, Paytm, BHIM, Amazon Pay, and CRED
                  histories alongside offline cash entries and scanned receipts—turning raw payments
                  into weekly charts and practical savings advice.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Explore Interactive Workspace</span>
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>GPay · PhonePe · Paytm · BHIM · CRED</span>
                <span aria-hidden="true">/</span>
                <span>Offline Cash Logging</span>
                <span aria-hidden="true">/</span>
                <span>Gemini Receipt OCR & Voice Advisor</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                <img
                  src="/src/assets/images/fintrack_hero_editorial_1797083344552.jpg"
                  alt="Minimalist desk with smartphone UPI payment confirmation and printed paper receipt"
                  referrerPolicy="no-referrer"
                  className="w-full h-full lg:h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 text-white flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-300">Sample Monthly Ledger</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums">
                      {formatINR(31597)} spent of {formatINR(45000)}
                    </p>
                  </div>
                  <p className="text-xs text-slate-200">
                    UPI Sync · Receipt Scan · Cash
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column KPI Strip below hero split */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Supported UPI Rails</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                6 Apps
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                GPay, PhonePe, Paytm, BHIM, Amazon Pay, CRED
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Expense Categories</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                12 Auto-Sorted
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Dining, groceries, commute, utilities, rent & more
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bill & Receipt OCR</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                Line-Item AI
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Upload or capture bills to extract totals & items
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Financial Coaching</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                Chat + Live Voice
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Real-time spoken & text advice on your actual spend
              </p>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Section */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-14 border-t border-slate-200 dark:border-slate-800">
          <div className="max-w-2xl space-y-2 mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Built for how money actually moves in India
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Your expenses split across three UPI apps, occasional cash auto-rides, and paper
              pharmacy or supermarket bills. Fintrack AI brings them into one chronological view.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-teal-700 dark:text-teal-400">
                  <Smartphone className="w-5 h-5" />
                  <span className="text-sm font-semibold">01. Multi-App UPI Synchronization & SMS Parser</span>
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Normalize GPay, PhonePe, Paytm, BHIM, Amazon Pay, and CRED in one click
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                  Link your UPI handles, sync recent normalized feeds with UTR deduplication, or
                  paste bank SMS alerts and CSV statements so Gemini AI extracts merchants, dates,
                  and categories automatically.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">SWIGGY*INSTAMART</p>
                  <p className="text-slate-500 dark:text-slate-400">Groceries · PhonePe</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">BLUE TOKAI*BLR</p>
                  <p className="text-slate-500 dark:text-slate-400">Food & Dining · GPay</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">BESCOM*POWER</p>
                  <p className="text-slate-500 dark:text-slate-400">Bills & Utilities · CRED</p>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-teal-700 dark:text-teal-400">
                  <Wallet className="w-5 h-5" />
                  <span className="text-sm font-semibold">02. Offline Cash Entry</span>
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Log cash spends in seconds
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Paid an auto rickshaw, local vegetable market, or house help in cash? Enter the
                  merchant and amount—Fintrack AI suggests the exact category automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={onLaunchDemo}
                className="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline text-left cursor-pointer"
              >
                Try adding an offline expense →
              </button>
            </div>

            <div id="scanner" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-4">
              <div className="flex items-center gap-3 text-teal-700 dark:text-teal-400">
                <Camera className="w-5 h-5" />
                <span className="text-sm font-semibold">03. Multimodal Bill & Receipt OCR</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Snap or upload any thermal bill, restaurant check, or tax invoice
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Extracts store name, bill date, GST breakdown, line items, and final rupee total
                while classifying the transaction accurately.
              </p>
            </div>

            <div id="analytics" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-4">
              <div className="flex items-center gap-3 text-teal-700 dark:text-teal-400">
                <TrendingUp className="w-5 h-5" />
                <span className="text-sm font-semibold">04. Weekly & Monthly Visuals</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Spot weekend spikes and category overruns immediately
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Switch seamlessly between 7-day daily burn bars and 6-month trend comparisons with
                per-category budget caps.
              </p>
            </div>

            <div id="advisor" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-4">
              <div className="flex items-center gap-3 text-teal-700 dark:text-teal-400">
                <Mic className="w-5 h-5" />
                <span className="text-sm font-semibold">05. Chat & Live Voice Coach</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Ask about your spending by text or real-time voice
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Discuss your monthly budget over live voice or text chat with concrete rupee
                recommendations grounded in your ledger.
              </p>
            </div>
          </div>
        </section>

        {/* Bottom Conversion Band */}
        <section className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-slate-900 dark:bg-slate-900 border border-slate-800 rounded-xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-white">
            <div className="space-y-2 max-w-xl">
              <div className="flex items-center gap-2 text-teal-400 text-xs font-medium">
                <ShieldCheck className="w-4 h-4" />
                <span>Private per-user cloud ledger backed by Firebase</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">
                Start organizing your UPI & cash expenses today
              </h2>
              <p className="text-sm text-slate-300">
                Sign in with Google to save your personal history securely across devices, or test
                every tool right away in the interactive preview workspace.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="px-5 py-3 text-sm font-semibold text-slate-950 bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
              <button
                type="button"
                onClick={onLaunchDemo}
                className="px-5 py-3 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Live Workspace
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Fintrack AI</span>
            <span>Personal Expense & UPI Intelligence</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onToggleTheme}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            </button>
            <button
              type="button"
              onClick={onLaunchDemo}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
