import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, FileText, Upload, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  formatINR,
  UPI_APPS,
  type ExpenseCategory,
  type ScannedReceipt,
  type UpiApp,
} from '../types';
import type { NewTransactionInput } from '../services/firestoreService';

interface ReceiptScannerProps {
  onSaveTransaction: (input: NewTransactionInput) => Promise<void>;
}

const SAMPLE_RECEIPT_URL = '/src/assets/images/sample_grocery_receipt_1797083344714.jpg';

export const ReceiptScanner: React.FC<ReceiptScannerProps> = ({ onSaveTransaction }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ScannedReceipt | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Camera modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const analyzeBase64 = async (base64: string, mime: string) => {
    setScanning(true);
    setError(null);
    setSavedNotice(null);
    setDraft(null);
    try {
      const resp = await fetch('/api/ai/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType: mime }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not analyze receipt.');
      }
      setDraft(data.receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt OCR scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleFileSelected = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') return;
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      const detectedMime = file.type || 'image/jpeg';
      setPreviewUrl(detectedMime === 'application/pdf' ? null : result);
      setMimeType(detectedMime);
      analyzeBase64(base64, detectedMime);
    };
    reader.readAsDataURL(file);
  };

  const handleUseSampleReceipt = async () => {
    setScanning(true);
    setError(null);
    setSavedNotice(null);
    try {
      const resp = await fetch(SAMPLE_RECEIPT_URL);
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result !== 'string') return;
        const commaIdx = result.indexOf(',');
        const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
        setPreviewUrl(result);
        setMimeType(blob.type || 'image/jpeg');
        analyzeBase64(base64, blob.type || 'image/jpeg');
      };
      reader.readAsDataURL(blob);
    } catch {
      setScanning(false);
      setError('Could not load sample receipt image.');
    }
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError('Camera access was blocked or unavailable. Please upload a receipt image instead.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    const base64 = dataUrl.split(',')[1];
    setPreviewUrl(dataUrl);
    setMimeType('image/jpeg');
    analyzeBase64(base64, 'image/jpeg');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveTransaction({
        merchant: draft.merchant,
        amount: Number(draft.amount) || 1,
        category: draft.category,
        paymentChannel: 'Receipt Scan',
        upiApp: draft.upiApp,
        upiRefId: draft.upiRefId,
        date: draft.date,
        notes: draft.notes || 'Scanned receipt',
        source: 'receipt_scan',
        lineItems: draft.lineItems || [],
      });
      setSavedNotice(`Saved "${draft.merchant}" (${formatINR(draft.amount)}) to ${draft.category}.`);
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scanned receipt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Capture & Upload */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Scan Bill or Receipt
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload any thermal bill, restaurant check, pharmacy invoice, or PDF—AI extracts merchant, items, and category
          </p>
        </div>

        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleFileSelected(f);
          }}
          className="block border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-slate-950/40"
        >
          {previewUrl ? (
            <div className="space-y-3">
              <img
                src={previewUrl}
                alt="Uploaded receipt preview"
                referrerPolicy="no-referrer"
                className="max-h-60 mx-auto rounded-lg object-contain border border-slate-200 dark:border-slate-800"
              />
              <p className="text-xs text-slate-500">Click or drop another receipt to replace</p>
            </div>
          ) : mimeType === 'application/pdf' && scanning ? (
            <div className="py-8 space-y-2">
              <FileText className="w-8 h-8 text-teal-600 mx-auto" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Reading PDF invoice...
              </p>
            </div>
          ) : (
            <div className="py-6 space-y-2">
              <Upload className="w-7 h-7 text-teal-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Drop receipt image or click to browse
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supports JPG, PNG, WebP, HEIC, and PDF
              </p>
            </div>
          )}
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileSelected(f);
            }}
            className="hidden"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={startCamera}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Take Photo</span>
          </button>

          <button
            type="button"
            onClick={handleUseSampleReceipt}
            disabled={scanning}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <span>Try Sample Receipt</span>
          </button>
        </div>

        {scanning && (
          <div className="p-3.5 text-xs font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 rounded-lg">
            Scanning receipt and categorizing line items...
          </div>
        )}

        {error && (
          <div className="p-3.5 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg">
            {savedNotice}
          </div>
        )}
      </div>

      {/* Right: Extracted Editable Receipt Form */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        {!draft ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
            <img
              src={SAMPLE_RECEIPT_URL}
              alt="Sample Indian grocery receipt on limestone surface"
              referrerPolicy="no-referrer"
              className="w-44 h-32 object-cover rounded-lg border border-slate-200 dark:border-slate-800"
            />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Extracted Receipt Details Appear Here
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Upload any photo or click “Try Sample Receipt” to watch Gemini OCR extract the
              merchant, tax invoice number, date, total amount, and every itemized product.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Review Extracted Receipt
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Confidence: {draft.confidence} · Edit any field before saving
                </p>
              </div>
              <span className="font-mono text-lg font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                {formatINR(Number(draft.amount) || 0)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Merchant
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={draft.merchant}
                  onChange={(e) => setDraft({ ...draft, merchant: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Total Amount (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={draft.amount}
                  onChange={(e) => setDraft({ ...draft, amount: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Category (Auto-Detected)
                </label>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as ExpenseCategory })}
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
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Bill Date
                </label>
                <input
                  type="date"
                  required
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Payment Method / App
                </label>
                <select
                  value={draft.upiApp}
                  onChange={(e) => setDraft({ ...draft, upiApp: e.target.value as UpiApp })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
                >
                  {UPI_APPS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Invoice / Ref ID
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.upiRefId}
                  onChange={(e) => setDraft({ ...draft, upiRefId: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {draft.lineItems && draft.lineItems.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Extracted Line Items ({draft.lineItems.length})
                </p>
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-mono text-slate-700 dark:text-slate-300">
                  {draft.lineItems.map((item, idx) => (
                    <div key={idx} className="truncate">
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Notes & Tax Summary
              </label>
              <input
                type="text"
                maxLength={300}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Discard
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Scanned Expense'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Live Camera Snapshot Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Capture Receipt Photo
              </span>
              <button
                type="button"
                onClick={stopCamera}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black aspect-[4/3] relative">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            </div>
            <div className="p-4 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={capturePhoto}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer"
              >
                Capture & Scan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
