import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Send, SlidersHorizontal, Volume2 } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  formatINR,
  type CategoryBudget,
  type ChatMessage,
  type ExpenseCategory,
  type ExpenseTransaction,
} from '../types';

interface AiAdvisorChatProps {
  transactions: ExpenseTransaction[];
  budgets: CategoryBudget[];
  monthlyBudget: number;
  onUpdateMonthlyBudget: (amount: number) => Promise<void>;
  onUpdateCategoryBudget: (category: ExpenseCategory, limit: number) => Promise<void>;
}

const QUICK_PROMPTS = [
  'Where am I overspending this month?',
  'How can I save ₹5,000 next month?',
  'Audit my frequent small UPI orders',
  'Suggest realistic category budget caps',
];

function floatTo16BitPcmBase64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const numSamples = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export const AiAdvisorChat: React.FC<AiAdvisorChatProps> = ({
  transactions,
  budgets,
  monthlyBudget,
  onUpdateMonthlyBudget,
  onUpdateCategoryBudget,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'I am Fintrack AI. Ask me about your UPI spending patterns, weekly burn rate, or where to trim recurring expenses—or start a Live Voice session to talk through your budget in real time.',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Budget controls
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));
  const [selectedBudgetCat, setSelectedBudgetCat] = useState<ExpenseCategory>('Food & Dining');
  const [catLimitDraft, setCatLimitDraft] = useState('7500');
  const [savingBudget, setSavingBudget] = useState(false);

  // Live Voice session state
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [liveUserTranscript, setLiveUserTranscript] = useState('');
  const [liveModelTranscript, setLiveModelTranscript] = useState('');

  const mutedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setBudgetDraft(String(monthlyBudget));
  }, [monthlyBudget]);

  useEffect(() => {
    const found = budgets.find((b) => b.category === selectedBudgetCat);
    if (found) setCatLimitDraft(String(found.monthlyLimit));
  }, [selectedBudgetCat, budgets]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, liveModelTranscript, liveUserTranscript]);

  const spendingSummary = useMemo(() => {
    const now = new Date();
    const monthPrefix = now.toISOString().slice(0, 7);
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const weekAgoIso = weekAgo.toISOString().slice(0, 10);

    const monthTxs = transactions.filter((t) => t.date.startsWith(monthPrefix));
    const weeklyTxs = transactions.filter((t) => t.date >= weekAgoIso);

    const totalSpend = monthTxs.reduce((s, t) => s + t.amount, 0);
    const weeklySpend = weeklyTxs.reduce((s, t) => s + t.amount, 0);

    const catMap = new Map<ExpenseCategory, number>();
    const channelMap = new Map<string, number>();

    for (const tx of monthTxs) {
      catMap.set(tx.category, (catMap.get(tx.category) ?? 0) + tx.amount);
      const chKey = `${tx.paymentChannel} (${tx.upiApp})`;
      channelMap.set(chKey, (channelMap.get(chKey) ?? 0) + tx.amount);
    }

    const budgetMap = new Map(budgets.map((b) => [b.category, b.monthlyLimit]));

    return {
      currency: 'INR',
      currentMonth: monthPrefix,
      monthlyBudget,
      totalSpend,
      budgetRemaining: monthlyBudget - totalSpend,
      weeklySpend,
      byCategory: Array.from(catMap.entries())
        .map(([category, amount]) => ({
          category,
          amount,
          limit: budgetMap.get(category),
        }))
        .sort((a, b) => b.amount - a.amount),
      byChannel: Array.from(channelMap.entries())
        .map(([channel, amount]) => ({ channel, amount }))
        .sort((a, b) => b.amount - a.amount),
      recentTransactions: transactions.slice(0, 15).map((t) => ({
        merchant: t.merchant,
        amount: t.amount,
        category: t.category,
        date: t.date,
        upiApp: t.upiApp,
        paymentChannel: t.paymentChannel,
      })),
    };
  }, [transactions, budgets, monthlyBudget]);

  // Keep Live Voice context fresh when ledger changes mid-call
  useEffect(() => {
    if (voiceStatus === 'live' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context_update',
          summary: spendingSummary,
        })
      );
    }
  }, [spendingSummary, voiceStatus]);

  const stopVoiceSession = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current.clear();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setVoiceStatus('idle');
    setMuted(false);
    mutedRef.current = false;
  };

  useEffect(() => {
    return () => {
      stopVoiceSession();
    };
  }, []);

  const playPcmChunk = (base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      outCtx.resume().catch(() => {});
    }

    const floatData = base64PcmToFloat32(base64Audio);
    const buffer = outCtx.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  };

  const startVoiceSession = async () => {
    if (voiceStatus !== 'idle') return;
    setVoiceError(null);
    setVoiceStatus('connecting');
    setLiveUserTranscript('');
    setLiveModelTranscript('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            voiceName: 'Zephyr',
            summary: spendingSummary,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            error?: string;
            sessionClosed?: boolean;
          };

          if (msg.error) {
            setVoiceError(msg.error);
            stopVoiceSession();
            return;
          }

          if (msg.ready) {
            setVoiceStatus('live');
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            source.connect(processor);
            processor.connect(inputCtx.destination);

            processor.onaudioprocess = (e) => {
              if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
              const pcmBase64 = floatTo16BitPcmBase64(e.inputBuffer.getChannelData(0));
              ws.send(JSON.stringify({ audio: pcmBase64 }));
            };
          }

          if (msg.audio) {
            playPcmChunk(msg.audio);
          }

          if (msg.inputTranscript) {
            setLiveUserTranscript((prev) => `${prev}${msg.inputTranscript}`);
          }

          if (msg.outputTranscript) {
            setLiveModelTranscript((prev) => `${prev}${msg.outputTranscript}`);
          }

          if (msg.interrupted) {
            for (const src of activeSourcesRef.current) {
              try {
                src.stop();
              } catch {
                // ignore
              }
            }
            activeSourcesRef.current.clear();
            if (outputCtxRef.current) {
              nextStartTimeRef.current = outputCtxRef.current.currentTime;
            }
          }

          if (msg.turnComplete) {
            setLiveUserTranscript((uText) => {
              if (uText.trim()) {
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `voice_u_${Date.now()}`,
                    role: 'user',
                    text: uText.trim(),
                    timestamp: new Date().toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  },
                ]);
              }
              return '';
            });
            setLiveModelTranscript((mText) => {
              if (mText.trim()) {
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `voice_m_${Date.now()}`,
                    role: 'model',
                    text: mText.trim(),
                    timestamp: new Date().toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  },
                ]);
              }
              return '';
            });
          }

          if (msg.sessionClosed) {
            stopVoiceSession();
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        setVoiceError('Live Voice connection failed. Please try again.');
        stopVoiceSession();
      };

      ws.onclose = () => {
        if (voiceStatus !== 'idle') {
          stopVoiceSession();
        }
      };
    } catch {
      setVoiceError('Microphone permission is required for Live Voice coaching.');
      stopVoiceSession();
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
  };

  const sendTextMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setChatError(null);

    try {
      const resp = await fetch('/api/ai/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          summary: spendingSummary,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not reach Fintrack AI advisor.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Advisor request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleSaveMonthlyBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(budgetDraft);
    if (!Number.isFinite(val) || val <= 0) return;
    setSavingBudget(true);
    try {
      await onUpdateMonthlyBudget(val);
    } finally {
      setSavingBudget(false);
    }
  };

  const handleSaveCategoryBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(catLimitDraft);
    if (!Number.isFinite(val) || val <= 0) return;
    setSavingBudget(true);
    try {
      await onUpdateCategoryBudget(selectedBudgetCat, val);
    } finally {
      setSavingBudget(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Chat + Live Voice Coach */}
      <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col h-[640px]">
        {/* Header with Live Voice Trigger */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Fintrack AI Financial Advisor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Budgeting & saving insights grounded in your {formatINR(spendingSummary.totalSpend)}{' '}
              monthly spend
            </p>
          </div>

          <div className="flex items-center gap-2">
            {voiceStatus === 'idle' ? (
              <button
                type="button"
                onClick={startVoiceSession}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Start Live Voice Call</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{voiceStatus === 'connecting' ? 'Connecting...' : 'Live Audio'}</span>
                </span>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg cursor-pointer"
                >
                  {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{muted ? 'Unmute' : 'Mute'}</span>
                </button>
                <button
                  type="button"
                  onClick={stopVoiceSession}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>End</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {voiceError && (
          <div className="mx-6 mt-3 p-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg">
            {voiceError}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {msg.text}
              </div>
              <span className="mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                {msg.role === 'user' ? 'You' : 'Fintrack AI'} · {msg.timestamp}
              </span>
            </div>
          ))}

          {liveUserTranscript && (
            <div className="flex flex-col items-end">
              <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm bg-slate-900/80 text-white italic">
                {liveUserTranscript}
              </div>
              <span className="mt-1 text-[11px] text-teal-600">Speaking live...</span>
            </div>
          )}

          {liveModelTranscript && (
            <div className="flex flex-col items-start">
              <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm bg-teal-50 dark:bg-teal-950/40 text-slate-900 dark:text-slate-100 border border-teal-200 dark:border-teal-900">
                {liveModelTranscript}
              </div>
              <span className="mt-1 text-[11px] text-teal-600">Fintrack AI (Voice)</span>
            </div>
          )}

          {sending && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Analyzing your ledger...
            </div>
          )}

          {chatError && (
            <div className="p-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg">
              {chatError}
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Quick Prompts + Input */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendTextMessage(q)}
                disabled={sending}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendTextMessage(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about savings targets, UPI habits, or weekly spending..."
              className="flex-1 px-4 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>

      {/* Right: Budget Targets & Automated Alert Summary */}
      <div className="lg:col-span-4 space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-teal-600" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Budget Guardrails
            </h3>
          </div>

          <form onSubmit={handleSaveMonthlyBudget} className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Overall Monthly Target (INR)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="500"
                step="100"
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                className="flex-1 px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white tabular-nums"
              />
              <button
                type="submit"
                disabled={savingBudget}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Update
              </button>
            </div>
          </form>

          <form onSubmit={handleSaveCategoryBudget} className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Set Category Monthly Cap
            </label>
            <select
              value={selectedBudgetCat}
              onChange={(e) => setSelectedBudgetCat(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="100"
                step="100"
                value={catLimitDraft}
                onChange={(e) => setCatLimitDraft(e.target.value)}
                className="flex-1 px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white tabular-nums"
              />
              <button
                type="submit"
                disabled={savingBudget}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer"
              >
                Save Cap
              </button>
            </div>
          </form>
        </div>

        {/* Live Pacing Signals */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Monthly Pace Check
          </h3>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Current Month Spend</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {formatINR(spendingSummary.totalSpend)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Last 7 Days Burn</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {formatINR(spendingSummary.weeklySpend)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Remaining Headroom</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  spendingSummary.budgetRemaining >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatINR(spendingSummary.budgetRemaining)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
