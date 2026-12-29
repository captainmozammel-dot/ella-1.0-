import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  FilePlus2,
  Loader2,
  MessageSquare,
  Monitor,
  ScanSearch,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { analyzeCircleSearch, type CircleSearchResult } from '../utils/aiClient';

interface CircleToSearchModalProps {
  open: boolean;
  language: 'auto' | 'en' | 'bn';
  onClose: () => void;
  onSaveNote: (title: string, content: string, snapshotDataUrl?: string) => void;
  onAskElla: (promptText: string) => void;
  onCopy: (text: string) => void;
}

interface StrokePt {
  x: number;
  y: number;
}

export const CircleToSearchModal: React.FC<CircleToSearchModalProps> = ({
  open,
  language,
  onClose,
  onSaveNote,
  onAskElla,
  onCopy,
}) => {
  const [sourceImageUrl, setSourceImageUrl] = useState<string>('');
  const [cropDataUrl, setCropDataUrl] = useState<string>('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [stroke, setStroke] = useState<StrokePt[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<CircleSearchResult | null>(null);
  const [captureError, setCaptureError] = useState('');

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setStroke([]);
      setDrawing(false);
      setResult(null);
      setCaptureError('');
      setCropDataUrl('');
    } else if (!sourceImageUrl) {
      // Automatically create a live sample preview of Ella's current viewport / news snapshot if no display capture yet
      createLiveAppPreviewSnapshot();
    }
  }, [open]);

  const createLiveAppPreviewSnapshot = () => {
    try {
      const c = document.createElement('canvas');
      c.width = 1280;
      c.height = 720;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 1280, 720);
      grad.addColorStop(0, '#172554');
      grad.addColorStop(0.55, '#1e1b4b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);

      // Clean info card representing current on-screen dashboard summary for immediate testing
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(72, 64, 1136, 592);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('Ella Active Screen Snapshot · Dhaka 24°C', 110, 130);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '24px sans-serif';
      ctx.fillText('• AI revolution accelerates across open-weight & mobile assistants', 110, 200);
      ctx.fillText('• Android 9+ Device Bridge & Offline Mode active (Time, Alarms, Notes, Calls)', 110, 250);
      ctx.fillText('• Weather: Partly Cloudy · High 28°C / Low 20°C · Humidity 72%', 110, 300);
      ctx.fillText('• Tip: Click "Capture Active Screen" above to scan any phone/TV/desktop window,', 110, 385);
      ctx.fillText('  or upload any screenshot and draw a circle around text or objects.', 110, 425);

      setSourceImageUrl(c.toDataURL('image/jpeg', 0.9));
    } catch {
      // ignore canvas errors
    }
  };

  const handleCaptureScreen = async () => {
    setCaptureError('');
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureError('Screen capture API unavailable in this WebView — upload or paste any screenshot instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 15 },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => window.setTimeout(r, 180));

      const w = Math.min(1440, video.videoWidth || 1280);
      const h = Math.round((w * (video.videoHeight || 720)) / (video.videoWidth || 1280));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')?.drawImage(video, 0, 0, w, h);

      stream.getTracks().forEach((t) => t.stop());
      setSourceImageUrl(canvas.toDataURL('image/jpeg', 0.9));
      setStroke([]);
      setResult(null);
      setCropDataUrl('');
    } catch {
      setCaptureError('Screen capture was cancelled or blocked by browser permissions.');
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceImageUrl(reader.result);
        setStroke([]);
        setResult(null);
        setCropDataUrl('');
      }
    };
    reader.readAsDataURL(file);
  };

  const runAnalysisForBounds = async (points: StrokePt[] | null) => {
    const img = imgRef.current;
    if (!img || !sourceImageUrl) return;
    setAnalyzing(true);
    setResult(null);

    try {
      const natW = img.naturalWidth || 1280;
      const natH = img.naturalHeight || 720;
      let sx = 0;
      let sy = 0;
      let sw = natW;
      let sh = natH;

      if (points && points.length >= 4) {
        const xs = points.map((p) => p.x);
        const ys = points.map((p) => p.y);
        const minX = Math.max(0, Math.min(...xs) - 0.03);
        const maxX = Math.min(1, Math.max(...xs) + 0.03);
        const minY = Math.max(0, Math.min(...ys) - 0.03);
        const maxY = Math.min(1, Math.max(...ys) + 0.03);
        if (maxX - minX > 0.04 && maxY - minY > 0.04) {
          sx = Math.round(minX * natW);
          sy = Math.round(minY * natH);
          sw = Math.max(32, Math.round((maxX - minX) * natW));
          sh = Math.max(32, Math.round((maxY - minY) * natH));
        }
      }

      const outCanvas = document.createElement('canvas');
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      outCanvas.width = Math.round(sw * scale);
      outCanvas.height = Math.round(sh * scale);
      const ctx = outCanvas.getContext('2d');
      ctx?.drawImage(img, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);

      const croppedUrl = outCanvas.toDataURL('image/jpeg', 0.88);
      setCropDataUrl(croppedUrl);
      const res = await analyzeCircleSearch(croppedUrl, customPrompt, language);
      setResult(res);
    } finally {
      setAnalyzing(false);
    }
  };

  const toRelPt = (clientX: number, clientY: number): StrokePt | null => {
    const el = canvasWrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  if (!open) return null;

  const polyPoints = stroke.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');

  return (
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/75 backdrop-blur-md p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Circle to Search"
    >
      <div className="glass-panel-strong rounded-3xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden border border-white/25 shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/15 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-sky-500/25 border border-sky-300/35 flex items-center justify-center">
              <ScanSearch className="w-5 h-5 text-sky-200" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                Circle to Search
              </h2>
              <p className="text-[11px] text-white/65">
                Draw a circle around anything on screen — or press Analyze Full Screen on Android TV
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCaptureScreen()}
              className="px-3 py-2 rounded-xl accent-bg hover:brightness-110 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Monitor className="w-3.5 h-3.5" />
              Capture Active Screen
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5" />
              Screenshot
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              aria-label="Close Circle to Search"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Interactive Lasso Canvas */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div
              ref={canvasWrapRef}
              onPointerDown={(e) => {
                const pt = toRelPt(e.clientX, e.clientY);
                if (!pt) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrawing(true);
                setStroke([pt]);
              }}
              onPointerMove={(e) => {
                if (!drawing) return;
                const pt = toRelPt(e.clientX, e.clientY);
                if (pt) setStroke((prev) => [...prev, pt]);
              }}
              onPointerUp={(e) => {
                if (!drawing) return;
                setDrawing(false);
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                if (stroke.length >= 6) {
                  void runAnalysisForBounds(stroke);
                }
              }}
              className="relative aspect-video w-full rounded-2xl overflow-hidden bg-slate-950/70 border border-white/20 select-none touch-none cursor-crosshair"
            >
              {sourceImageUrl && (
                <img
                  ref={imgRef}
                  src={sourceImageUrl}
                  alt="Captured screen"
                  className="w-full h-full object-contain pointer-events-none"
                />
              )}
              {stroke.length > 1 && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  <polyline
                    points={polyPoints}
                    fill="rgba(56, 189, 248, 0.14)"
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-[11px] text-white/90 pointer-events-none">
                {drawing ? 'Release to analyze circled area...' : 'Drag to circle any area on the screen'}
              </div>
            </div>

            {captureError && (
              <p className="text-xs text-amber-200 bg-amber-500/15 border border-amber-300/25 rounded-xl px-3 py-2">
                {captureError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Optional question (e.g. Translate this / Summarize errors)..."
                className="flex-1 min-w-[180px] bg-black/35 border border-white/18 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-sky-400"
              />
              <button
                type="button"
                disabled={analyzing || !sourceImageUrl}
                onClick={() => void runAnalysisForBounds(null)}
                className="px-4 py-2.5 rounded-xl bg-sky-500/80 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer min-h-[42px] disabled:opacity-50"
              >
                {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Analyze Full Screen
              </button>
            </div>
          </div>

          {/* Summary & Quick Actions */}
          <div className="lg:col-span-5 rounded-2xl bg-black/30 border border-white/14 p-4 flex flex-col justify-between gap-3">
            {analyzing ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center gap-3">
                <Loader2 className="w-8 h-8 text-sky-300 animate-spin" />
                <p className="text-sm font-medium text-white">Analyzing circled region...</p>
                <p className="text-xs text-white/60">Extracting text and building summary</p>
              </div>
            ) : result ? (
              <div className="space-y-3 overflow-y-auto ella-scroll pr-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-white">{result.title}</h3>
                  {cropDataUrl && (
                    <img
                      src={cropDataUrl}
                      alt="Cropped selection"
                      className="w-16 h-12 object-cover rounded-lg border border-white/20 shrink-0"
                    />
                  )}
                </div>
                <p className="text-xs sm:text-sm text-white/88 leading-relaxed">{result.summary}</p>
                {result.keyPoints.length > 0 && (
                  <ul className="space-y-1.5">
                    {result.keyPoints.map((pt, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-sky-100/90 bg-white/6 border border-white/10 rounded-xl px-3 py-2"
                      >
                        • {pt}
                      </li>
                    ))}
                  </ul>
                )}
                {result.detectedText && (
                  <div className="rounded-xl bg-black/45 border border-white/12 p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-white/55">
                      <span>Detected Text</span>
                      <button
                        type="button"
                        onClick={() => onCopy(result.detectedText)}
                        className="text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    </div>
                    <p className="text-xs font-mono-tabular text-white/85 whitespace-pre-wrap max-h-28 overflow-y-auto">
                      {result.detectedText}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center gap-2.5 text-white/65">
                <Camera className="w-8 h-8 text-sky-300/75" />
                <p className="text-sm font-medium text-white/90">Ready to scan screen</p>
                <p className="text-xs max-w-[260px] leading-relaxed">
                  Circle anything in the preview on the left or click Capture Active Screen to summarize any app or page.
                </p>
              </div>
            )}

            {result && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/12 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onSaveNote(
                      result.title,
                      `${result.summary}${result.detectedText ? `\n\nText: ${result.detectedText}` : ''}`,
                      cropDataUrl || undefined
                    );
                    onClose();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Save to Notes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAskElla(`About this screen (${result.title}): ${result.summary}`);
                    onClose();
                  }}
                  className="py-2.5 px-3 rounded-xl accent-bg hover:brightness-110 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Ask Ella
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
