import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, type WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CATEGORIES = [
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

const UPI_APPS = [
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

const ALLOWED_RECEIPT_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
]);

// Dedicated module-scope Live API client (v1beta required for BidiGenerateContent)
const liveAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatAiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'AI service key is missing. Please configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key permission denied. Please verify your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unexpected error communicating with Gemini AI.',
  };
}

function buildLiveSystemInstruction(summary: unknown): string {
  const safeJson = JSON.stringify(summary ?? {}).slice(0, 8000);
  return `You are Fintrack AI's real-time voice financial advisor for users in India (INR rupees).
Speak naturally, concisely, and warmly—like a sharp personal finance coach on a quick phone call.
Keep spoken responses short (2 to 4 sentences per turn unless the user asks for a deeper breakdown) and cite exact rupee figures from the user's live ledger below.
Offer concrete savings targets, spot frequent small UPI leaks, and help plan weekly and monthly budgets.

User Live Expense Context:
${safeJson}`;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));

  // 1. Receipt Scanning & Itemized Categorization
  app.post('/api/ai/scan-receipt', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || imageBase64.length < 20 || imageBase64.length > 12_000_000) {
        return res.status(400).json({ error: 'Valid base64 receipt image data is required.' });
      }
      if (typeof mimeType !== 'string' || !ALLOWED_RECEIPT_MIMES.has(mimeType)) {
        return res.status(400).json({ error: 'Unsupported receipt file type. Use JPG, PNG, WebP, HEIC, or PDF.' });
      }

      const ai = getAiClient();
      const today = getTodayIso();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                data: imageBase64,
              },
            },
            {
              text:
                `Analyze this bill or receipt image carefully. Extract the merchant name, final total amount paid (numeric value only in INR unless clearly another currency converted or noted), transaction date in YYYY-MM-DD format (if year or date is missing or unclear, use "${today}"), best matching expense category from [${CATEGORIES.join(', ')}], payment app/method if shown from [${UPI_APPS.join(', ')}], receipt/invoice/UTR reference ID if visible, up to 12 concise itemized line items (e.g. "Amul Milk 1L x2 - 128"), and a short notes summary (taxes, GST, payment card/UPI note).`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              merchant: { type: Type.STRING, description: 'Store, restaurant, or vendor name.' },
              amount: { type: Type.NUMBER, description: 'Total final bill amount paid.' },
              date: { type: Type.STRING, description: 'Transaction date in YYYY-MM-DD format.' },
              category: {
                type: Type.STRING,
                enum: [...CATEGORIES],
                description: 'Best matching expense category.',
              },
              upiApp: {
                type: Type.STRING,
                enum: [...UPI_APPS],
                description: 'Detected payment app or method.',
              },
              upiRefId: { type: Type.STRING, description: 'Invoice, bill, or UPI UTR reference number if visible.' },
              lineItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 12 concise itemized lines from the receipt.',
              },
              notes: { type: Type.STRING, description: 'Short summary including taxes, GST, or discount notes.' },
              confidence: {
                type: Type.STRING,
                enum: ['high', 'medium', 'low'],
                description: 'Extraction confidence level.',
              },
            },
            required: ['merchant', 'amount', 'date', 'category', 'upiApp', 'upiRefId', 'lineItems', 'notes', 'confidence'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({ receipt: parsed });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. UPI SMS / Statement / CSV Smart Parser & Categorizer
  app.post('/api/ai/parse-upi', async (req, res) => {
    try {
      const { rawText, defaultApp } = req.body ?? {};
      if (typeof rawText !== 'string' || rawText.trim().length < 5 || rawText.length > 40000) {
        return res.status(400).json({ error: 'Please provide UPI SMS alerts, statement lines, or CSV text (5–40,000 chars).' });
      }
      const safeDefaultApp = typeof defaultApp === 'string' && UPI_APPS.includes(defaultApp as (typeof UPI_APPS)[number])
        ? defaultApp
        : 'GPay';

      const ai = getAiClient();
      const today = getTodayIso();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          `Parse the following UPI transaction history, bank SMS alerts, or CSV statement rows into structured debit/expense entries. Ignore incoming credits/refunds unless clearly an expense. For each expense, extract: merchant (clean readable name), amount (positive number), date (YYYY-MM-DD, fallback "${today}"), category (from [${CATEGORIES.join(', ')}]), upiApp (from [${UPI_APPS.join(', ')}], default "${safeDefaultApp}" if unspecified), upiRefId (UTR or ref number if present, else ""), and short notes.\n\nInput:\n${rawText}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                merchant: { type: Type.STRING },
                amount: { type: Type.NUMBER },
                date: { type: Type.STRING },
                category: { type: Type.STRING, enum: [...CATEGORIES] },
                upiApp: { type: Type.STRING, enum: [...UPI_APPS] },
                upiRefId: { type: Type.STRING },
                notes: { type: Type.STRING },
              },
              required: ['merchant', 'amount', 'date', 'category', 'upiApp', 'upiRefId', 'notes'],
            },
          },
        },
      });

      const items = JSON.parse((response.text ?? '[]').trim());
      return res.json({ transactions: Array.isArray(items) ? items.slice(0, 50) : [] });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Smart Auto-Categorization for Manual / Offline Expense
  app.post('/api/ai/categorize', async (req, res) => {
    try {
      const { merchant, notes } = req.body ?? {};
      if (typeof merchant !== 'string' || merchant.trim().length < 2 || merchant.length > 160) {
        return res.status(400).json({ error: 'Merchant or expense description is required.' });
      }
      const safeNotes = typeof notes === 'string' ? notes.slice(0, 300) : '';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Categorize this personal expense into exactly one category from [${CATEGORIES.join(', ')}]. Merchant/Description: "${merchant.trim()}". Notes: "${safeNotes}".`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING, enum: [...CATEGORIES] },
              reason: { type: Type.STRING },
            },
            required: ['category', 'reason'],
          },
        },
      });

      const result = JSON.parse((response.text ?? '{}').trim());
      return res.json(result);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Fintrack AI Financial & Budgeting Chatbot
  app.post('/api/ai/advisor', async (req, res) => {
    try {
      const { message, history, summary } = req.body ?? {};
      if (typeof message !== 'string' || message.trim().length === 0 || message.length > 2000) {
        return res.status(400).json({ error: 'Please enter a valid question for Fintrack AI.' });
      }

      const ai = getAiClient();
      const safeSummary = summary && typeof summary === 'object' ? summary : {};
      const safeHistory = Array.isArray(history) ? history.slice(-10) : [];

      const systemInstruction = `You are Fintrack AI, a sharp, practical personal finance and UPI expense advisor for users in India (INR ₹).
You analyze the user's real aggregated UPI, offline cash, and scanned receipt spending data provided below.
Rules:
1. Ground every answer in the actual numbers, categories, UPI apps, and merchants in the user's spending context.
2. Give concrete, actionable budgeting and saving advice (exact rupee targets, high-frequency small UPI leak detection, category reallocation, and weekly burn-rate pacing).
3. Keep responses concise, structured, and easy to scan—never use robotic corporate fluff or generic disclaimers. Format amounts with ₹ and commas (e.g., ₹4,250).
4. If the user has few or zero transactions, acknowledge that clearly and offer practical setup steps (connecting UPI history, logging offline cash, or scanning a receipt).

User Live Expense Context (JSON):
${JSON.stringify(safeSummary).slice(0, 12000)}`;

      const contents = [
        ...safeHistory
          .filter((m): m is { role: 'user' | 'model'; text: string } =>
            Boolean(m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
          )
          .map((m) => ({
            role: m.role,
            parts: [{ text: m.text.slice(0, 2000) }],
          })),
        {
          role: 'user' as const,
          parts: [{ text: message.trim() }],
        },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
        },
      });

      return res.json({ reply: response.text ?? 'I could not generate advice right now. Please try again.' });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', (clientWs: WebSocket) => {
    type LiveSession = Awaited<ReturnType<NonNullable<typeof liveAi>['live']['connect']>>;
    let sessionPromise: Promise<LiveSession> | null = null;
    let activeSession: LiveSession | null = null;
    let closed = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const connectLiveSession = (summary: unknown, voiceName = 'Zephyr') => {
      if (!liveAi) {
        sendSafe({
          error: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets to use Live Voice.',
        });
        return;
      }

      sessionPromise = liveAi.live
        .connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: buildLiveSystemInstruction(summary),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendSafe({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendSafe({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendSafe({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                sendSafe({ interrupted: true });
              }
              if (content?.turnComplete) {
                sendSafe({ turnComplete: true });
              }
            },
            onerror: (err: unknown) => {
              const formatted = formatAiError(err);
              sendSafe({ error: formatted.message });
            },
            onclose: () => {
              if (!closed) {
                sendSafe({ sessionClosed: true });
              }
            },
          },
        })
        .then((session) => {
          activeSession = session;
          if (!closed) {
            sendSafe({ ready: true });
          } else {
            try {
              session.close();
            } catch {
              // ignore
            }
          }
          return session;
        })
        .catch((err) => {
          const formatted = formatAiError(err);
          sendSafe({ error: formatted.message });
          throw err;
        });
    };

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          summary?: unknown;
          voiceName?: string;
          audio?: string;
          text?: string;
        };

        if (msg.type === 'init') {
          if (!sessionPromise) {
            const safeVoice =
              typeof msg.voiceName === 'string' && msg.voiceName.length <= 40 ? msg.voiceName : 'Zephyr';
            connectLiveSession(msg.summary, safeVoice);
          }
          return;
        }

        if (msg.type === 'context_update' && sessionPromise) {
          sessionPromise
            .then((session) => {
              session.sendContextUpdate({
                systemInstruction: buildLiveSystemInstruction(msg.summary),
              });
            })
            .catch(() => {
              // handled in initial catch
            });
          return;
        }

        if (typeof msg.audio === 'string' && sessionPromise) {
          sessionPromise
            .then((session) => {
              session.sendRealtimeInput({
                audio: { data: msg.audio as string, mimeType: 'audio/pcm;rate=16000' },
              });
            })
            .catch(() => {
              // handled in initial catch
            });
          return;
        }

        if (typeof msg.text === 'string' && msg.text.trim() && sessionPromise) {
          sessionPromise
            .then((session) => {
              session.sendRealtimeInput({ text: msg.text!.trim().slice(0, 1000) });
            })
            .catch(() => {
              // handled in initial catch
            });
        }
      } catch {
        sendSafe({ error: 'Malformed Live Audio message payload.' });
      }
    });

    clientWs.on('close', () => {
      closed = true;
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // ignore
        }
      }
    });
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`Fintrack AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Fintrack AI server:', err);
  process.exit(1);
});
