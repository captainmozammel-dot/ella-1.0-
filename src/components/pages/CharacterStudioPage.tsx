import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Eye,
  FileCode2,
  Loader2,
  Pencil,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserRound,
  Volume2,
  Wand2,
} from 'lucide-react';
import type { CharacterCalibration, CharacterProfile, EmotionTag, VisemeState } from '../../types';
import { autoCalibrateCharacterImage } from '../../utils/aiClient';
import { normalizeCalibration, sampleCharacterSkinTone, type SkinTone } from '../../utils/characterSkin';

type CalibKey = 'leftEye' | 'rightEye' | 'mouth' | 'hand';

const CALIB_LABELS: { id: CalibKey; label: string; short: string; dot: string }[] = [
  { id: 'leftEye', label: 'Left Eye', short: 'L Eye', dot: 'bg-emerald-400' },
  { id: 'rightEye', label: 'Right Eye', short: 'R Eye', dot: 'bg-sky-400' },
  { id: 'mouth', label: 'Mouth (Lip Sync)', short: 'Mouth', dot: 'bg-rose-400' },
  { id: 'hand', label: 'Hand Pivot', short: 'Hand', dot: 'bg-amber-400' },
];

const EMOTIONS: EmotionTag[] = [
  'happy',
  'warm',
  'curious',
  'thinking',
  'excited',
  'empathetic',
  'listening',
  'calm',
];

function clampPct(v: number): number {
  return Math.round(Math.max(2, Math.min(98, v)) * 10) / 10;
}

function downscaleImageFile(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('invalid result'));
        return;
      }
      const rawUrl = reader.result;
      const img = new Image();
      img.onerror = () => reject(new Error('image decode failed'));
      img.onload = () => {
        const maxDim = 1100;
        const w = img.naturalWidth || 800;
        const h = img.naturalHeight || 1000;
        if (Math.max(w, h) <= maxDim && rawUrl.length < 900_000) {
          resolve({ dataUrl: rawUrl, width: w, height: h });
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawUrl, width: w, height: h });
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/webp';
        const outUrl = mime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/webp', 0.9);
        resolve({ dataUrl: outUrl, width: cw, height: ch });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function imageUrlToDataUrl(url: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('load failed'));
      img.src = url;
    });
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 512, img.naturalHeight || 512));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || 512) * scale));
    c.height = Math.max(1, Math.round((img.naturalHeight || 512) * scale));
    const ctx = c.getContext('2d');
    if (!ctx) return url.startsWith('data:image/') ? url : null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } catch {
    return url.startsWith('data:image/') ? url : null;
  }
}

export const CharacterStudioPage: React.FC<{
  character: CharacterProfile;
  characters: CharacterProfile[];
  emotion: EmotionTag;
  isSpeaking: boolean;
  viseme: VisemeState;
  onSelectCharacter: (id: string) => void;
  onAddCharacter: (next: CharacterProfile) => void;
  onUpdateCharacter: (next: CharacterProfile) => void;
  onDeleteCharacter: (id: string) => void;
  onResetBuiltin: () => void;
  onTestEmotion: (emotion: EmotionTag, speak?: boolean) => void;
  onStopSpeaking: () => void;
  onOpenFloat: () => void;
  onToast: (title: string, description?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}> = ({
  character,
  characters,
  emotion,
  isSpeaking,
  viseme,
  onSelectCharacter,
  onAddCharacter,
  onUpdateCharacter,
  onDeleteCharacter,
  onResetBuiltin,
  onTestEmotion,
  onStopSpeaking,
  onOpenFloat,
  onToast,
}) => {
  const [calibTarget, setCalibTarget] = useState<CalibKey | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<CalibKey>('mouth');
  const [draggingPoint, setDraggingPoint] = useState<CalibKey | null>(null);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [showMarkers, setShowMarkers] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [studioBlink, setStudioBlink] = useState(false);
  const [studioSkin, setStudioSkin] = useState<SkinTone>({ r: 246, g: 222, b: 214 });
  const [live2dStatus, setLive2dStatus] = useState<{
    name: string;
    expressions: number;
    motions: number;
    textures: number;
    physics: boolean;
  } | null>(null);

  const canvasBoxRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const live2dRef = useRef<HTMLInputElement | null>(null);
  const characterRef = useRef(character);
  characterRef.current = character;

  // Sample character's true cheek skin tone for accurate Studio blink & mouth overlay preview
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setStudioSkin(sampleCharacterSkinTone(img, character.calibration));
    };
    img.src = character.imageUrl;
  }, [character.imageUrl, character.calibration]);

  // Periodic natural eye blink in the Studio live preview
  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const schedule = () => {
      t1 = window.setTimeout(() => {
        setStudioBlink(true);
        t2 = window.setTimeout(() => {
          setStudioBlink(false);
          schedule();
        }, 150);
      }, 2800 + Math.random() * 1800);
    };
    schedule();
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const runAutoCalibrate = async (targetChar: CharacterProfile) => {
    setAutoDetecting(true);
    try {
      const dataUrl = await imageUrlToDataUrl(targetChar.imageUrl);
      if (!dataUrl) {
        onToast('Auto-detect unavailable', 'Drag the dots directly onto the eyes, mouth, and hand.', 'warning');
        return;
      }
      const detected = await autoCalibrateCharacterImage(dataUrl);
      if (detected.calibration) {
        const latest = characterRef.current.id === targetChar.id ? characterRef.current : targetChar;
        onUpdateCharacter({
          ...latest,
          framing: latest.isCutout ? 'cutout' : detected.framing || latest.framing,
          calibration: detected.calibration,
        });
        onToast(
          'Face & hand calibrated',
          `Detected eyes, mouth, and hand landmarks for ${targetChar.name}.`,
          'success'
        );
      } else {
        onToast('Manual adjustment ready', 'Drag any anchor dot or use the sliders to fine-tune.', 'info');
      }
    } finally {
      setAutoDetecting(false);
    }
  };

  const loadFile = async (file: File) => {
    if (file.name.endsWith('.model3.json')) {
      void loadLive2DModelJson(file);
      return;
    }
    if (!file.type.startsWith('image/')) {
      onToast(
        'Unsupported file',
        'Choose a PNG, JPG, WebP image or a Live2D .model3.json file.',
        'warning'
      );
      return;
    }
    try {
      const { dataUrl, width, height } = await downscaleImageFile(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Custom';
      const isWide = width / Math.max(1, height) > 1.25;
      const isPng = file.type === 'image/png';
      const created: CharacterProfile = {
        id: `custom-${Date.now()}`,
        name: cleanName,
        imageUrl: dataUrl,
        type: 'image',
        framing: isWide ? 'scene' : isPng ? 'cutout' : 'portrait',
        isCutout: isPng && !isWide,
        calibration: isWide
          ? {
              leftEye: { x: 48, y: 35 },
              rightEye: { x: 56, y: 37 },
              mouth: { x: 52, y: 45 },
              hand: { x: 57, y: 53 },
              eyeScale: 1.0,
              mouthScale: 1.0,
            }
          : {
              leftEye: { x: 42, y: 38 },
              rightEye: { x: 58, y: 38 },
              mouth: { x: 50, y: 49 },
              hand: { x: 60, y: 60 },
              eyeScale: 1.0,
              mouthScale: 1.0,
            },
      };
      onAddCharacter(created);
      setShowMarkers(true);
      onToast(
        'Character added — auto-calibrating...',
        `Detecting eyes, mouth & hand positions on ${cleanName}.`,
        'info'
      );
      void runAutoCalibrate(created);
    } catch {
      onToast('Could not load image', 'Please try another PNG, JPG, or WebP file.', 'error');
    }
  };

  const loadLive2DModelJson = async (file: File) => {
    try {
      const text = await file.text();
      const json = JSON.parse(text) as {
        FileReferences?: {
          Textures?: string[];
          Expressions?: Array<{ Name?: string }>;
          Motions?: Record<string, unknown[]>;
          Physics?: string;
        };
      };
      const refs = json.FileReferences;
      if (!refs) {
        onToast('Invalid .model3.json', 'Missing FileReferences section.', 'error');
        return;
      }
      const motionGroups = refs.Motions ? Object.keys(refs.Motions).length : 0;
      const expressions = Array.isArray(refs.Expressions) ? refs.Expressions.length : 0;
      const textures = Array.isArray(refs.Textures) ? refs.Textures.length : 0;
      const modelName = file.name.replace(/\.model3\.json$/i, '');

      setLive2dStatus({
        name: modelName,
        expressions,
        motions: motionGroups,
        textures,
        physics: Boolean(refs.Physics),
      });

      onUpdateCharacter({
        ...character,
        live2dMeta: {
          modelName,
          expressions,
          motions: motionGroups,
          physics: Boolean(refs.Physics),
        },
      });

      onToast(
        'Live2D manifest inspected',
        `${modelName}: ${textures} textures, ${expressions} expressions, ${motionGroups} motion groups. Full Cubism .moc3 playback runs in the Zorin OS Electron runtime.`,
        'info'
      );
    } catch {
      onToast('Parse error', 'Could not parse .model3.json file.', 'error');
    }
  };

  const updatePointFromClient = (target: CalibKey, clientX: number, clientY: number) => {
    const box = canvasBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clampPct(((clientX - rect.left) / rect.width) * 100);
    const y = clampPct(((clientY - rect.top) / rect.height) * 100);
    const cur = characterRef.current;
    const updatedCalib: CharacterCalibration = {
      ...cur.calibration,
      [target]: { x, y },
    };
    onUpdateCharacter({
      ...cur,
      calibration: updatedCalib,
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!calibTarget || draggingPoint) return;
    updatePointFromClient(calibTarget, e.clientX, e.clientY);
    setSelectedPoint(calibTarget);
    const nextMap: Record<CalibKey, CalibKey | null> = {
      leftEye: 'rightEye',
      rightEye: 'mouth',
      mouth: 'hand',
      hand: null,
    };
    const next = nextMap[calibTarget];
    setCalibTarget(next);
    if (!next) {
      onToast('Calibration saved', 'Eye contact, viseme lip sync, and hand pivot updated.', 'success');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPoint) return;
    updatePointFromClient(draggingPoint, e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPoint) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      setDraggingPoint(null);
    }
  };

  const updateSelectedAxis = (axis: 'x' | 'y', val: number) => {
    const current = character.calibration[selectedPoint] || { x: 50, y: 50 };
    onUpdateCharacter({
      ...character,
      calibration: {
        ...character.calibration,
        [selectedPoint]: {
          ...current,
          [axis]: clampPct(val),
        },
      },
    });
  };

  const norm = normalizeCalibration(character.calibration);
  const { leftEye, rightEye, mouth, hand, eyeScale, mouthScale } = norm;
  const activePointValue =
    selectedPoint === 'hand' ? hand : norm[selectedPoint];
  const eyeDist = Math.max(6, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));
  const headTiltDeg = (Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180) / Math.PI;
  const mouthOpenPct = isSpeaking ? Math.max(0.45, viseme.open * 2.2) : 0;

  return (
    <div className="pointer-events-auto glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/15 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            Character Studio &amp; Live 2D Rig
          </h2>
          <p className="text-xs text-white/75">
            Active: {character.name} · Auto-detect or drag anchor dots onto eyes, lips &amp; hand
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={autoDetecting}
            onClick={() => void runAutoCalibrate(character)}
            className="px-3 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 border border-sky-300/35 text-xs font-medium text-sky-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {autoDetecting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            {autoDetecting ? 'Detecting...' : 'Auto-Detect Points'}
          </button>
          <button
            type="button"
            onClick={() => setShowMarkers((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors border ${
              showMarkers
                ? 'bg-white/20 text-white border-white/30'
                : 'bg-white/10 text-white/75 border-white/15 hover:bg-white/15'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {showMarkers ? 'Markers On' : 'Markers Off'}
          </button>
          <button
            type="button"
            onClick={onOpenFloat}
            className="px-3.5 py-1.5 rounded-lg accent-bg hover:brightness-110 text-xs font-medium text-white cursor-pointer"
          >
            Open Floating Mode
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive Live Preview + Precision Calibration Canvas */}
        <div className="lg:col-span-5 flex flex-col items-center gap-3">
          <div className="w-full flex justify-center">
            <div
              ref={canvasBoxRef}
              onClick={handleCanvasClick}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className={`relative inline-block rounded-2xl overflow-hidden border bg-slate-950/35 select-none touch-none ${
                calibTarget ? 'border-sky-400 ring-2 ring-sky-400/40 cursor-crosshair' : 'border-white/25'
              }`}
            >
              <img
                src={character.imageUrl}
                alt={character.name}
                referrerPolicy="no-referrer"
                draggable={false}
                className="block max-w-[320px] max-h-[410px] w-auto h-auto pointer-events-none"
              />

              {/* Precision Hairline Crosshair while dragging or placing a point */}
              {(draggingPoint || calibTarget) && showMarkers && (
                <>
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 w-px bg-sky-300/65 pointer-events-none"
                    style={{ left: `${activePointValue.x}%` }}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 h-px bg-sky-300/65 pointer-events-none"
                    style={{ top: `${activePointValue.y}%` }}
                  />
                </>
              )}

              {/* Live Emotion Blush Overlay inside Studio Preview */}
              {(emotion === 'happy' ||
                emotion === 'warm' ||
                emotion === 'excited' ||
                emotion === 'empathetic') && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute rounded-full bg-rose-400/35 blur-md pointer-events-none"
                    style={{
                      left: `${leftEye.x - 1}%`,
                      top: `${leftEye.y + eyeDist * 0.36}%`,
                      width: `${eyeDist * 0.44 * eyeScale}%`,
                      height: `${eyeDist * 0.22 * eyeScale}%`,
                      transform: `translate(-50%, -50%) rotate(${headTiltDeg}deg)`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute rounded-full bg-rose-400/35 blur-md pointer-events-none"
                    style={{
                      left: `${rightEye.x + 1}%`,
                      top: `${rightEye.y + eyeDist * 0.36}%`,
                      width: `${eyeDist * 0.44 * eyeScale}%`,
                      height: `${eyeDist * 0.22 * eyeScale}%`,
                      transform: `translate(-50%, -50%) rotate(${headTiltDeg}deg)`,
                    }}
                  />
                </>
              )}

              {/* Live Blink Preview matched to character's true cheek skin tone & eye scale */}
              {studioBlink && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute rounded-full pointer-events-none"
                    style={{
                      left: `${leftEye.x}%`,
                      top: `${leftEye.y}%`,
                      width: `${eyeDist * 0.48 * eyeScale}%`,
                      height: `${Math.max(3, eyeDist * 0.22 * eyeScale)}px`,
                      backgroundColor: `rgb(${studioSkin.r}, ${studioSkin.g}, ${studioSkin.b})`,
                      borderBottom: '2.5px solid rgba(38, 20, 30, 0.92)',
                      transform: `translate(-50%, -50%) rotate(${headTiltDeg}deg)`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute rounded-full pointer-events-none"
                    style={{
                      left: `${rightEye.x}%`,
                      top: `${rightEye.y}%`,
                      width: `${eyeDist * 0.48 * eyeScale}%`,
                      height: `${Math.max(3, eyeDist * 0.22 * eyeScale)}px`,
                      backgroundColor: `rgb(${studioSkin.r}, ${studioSkin.g}, ${studioSkin.b})`,
                      borderBottom: '2.5px solid rgba(38, 20, 30, 0.92)',
                      transform: `translate(-50%, -50%) rotate(${headTiltDeg}deg)`,
                    }}
                  />
                </>
              )}

              {/* Live Viseme Lip-Sync Mouth Preview inside Studio */}
              {isSpeaking && (
                <span
                  aria-hidden="true"
                  className="absolute rounded-full bg-rose-950/92 border border-rose-200/45 pointer-events-none transition-all duration-75"
                  style={{
                    left: `${mouth.x}%`,
                    top: `${mouth.y}%`,
                    width: `${Math.max(2.4, eyeDist * 0.25 * mouthScale * (1 - viseme.round * 0.3))}%`,
                    height: `${Math.max(1.1, mouthOpenPct * 1.4 * mouthScale)}%`,
                    boxShadow: `0 0 8px 3px rgba(${studioSkin.r}, ${studioSkin.g}, ${studioSkin.b}, 0.85)`,
                    transform: `translate(-50%, -50%) rotate(${headTiltDeg}deg)`,
                  }}
                />
              )}

              {/* Live Hand Pulse Ring when speaking or selected */}
              {(isSpeaking || selectedPoint === 'hand') && showMarkers && (
                <span
                  aria-hidden="true"
                  className={`absolute rounded-full border-2 border-amber-300/75 pointer-events-none ${
                    isSpeaking ? 'animate-ping' : ''
                  }`}
                  style={{
                    left: `${hand.x}%`,
                    top: `${hand.y}%`,
                    width: `${Math.max(6, eyeDist * 0.55)}%`,
                    height: `${Math.max(6, eyeDist * 0.55)}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                />
              )}

              {/* Draggable Calibration Anchor Dots with Pointer Capture */}
              {showMarkers &&
                CALIB_LABELS.map((m) => {
                  const pt = m.id === 'hand' ? hand : norm[m.id];
                  const isSelected = selectedPoint === m.id || calibTarget === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedPoint(m.id);
                        setDraggingPoint(m.id);
                        canvasBoxRef.current?.setPointerCapture(e.pointerId);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPoint(m.id);
                      }}
                      style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                      title={`Drag ${m.label}: ${pt.x}%, ${pt.y}%`}
                      aria-label={`Drag ${m.label} point`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${m.dot} ring-2 shadow-md cursor-grab active:cursor-grabbing transition-transform ${
                        isSelected ? 'w-4 h-4 ring-white scale-115 z-20' : 'w-3.5 h-3.5 ring-white/85 z-10'
                      }`}
                    />
                  );
                })}

              {calibTarget && (
                <div className="absolute inset-x-2 bottom-2 px-3 py-1.5 rounded-lg bg-slate-950/85 border border-sky-400/40 text-[11.5px] text-white text-center flex items-center justify-between gap-2">
                  <span>
                    Click image to place <strong>{CALIB_LABELS.find((c) => c.id === calibTarget)?.label}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCalibTarget(null);
                    }}
                    className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10.5px] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-white/75 font-mono-tabular">
            <span>L({leftEye.x},{leftEye.y})</span>
            <span>· R({rightEye.x},{rightEye.y})</span>
            <span>· M({mouth.x},{mouth.y})</span>
            <span>· H({hand.x},{hand.y})</span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-white/80">
            <span className="px-2.5 py-1 rounded-full bg-white/12 border border-white/20 capitalize">
              Mood: {emotion}
            </span>
            {isSpeaking ? (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="px-2.5 py-1 rounded-full bg-rose-500/75 hover:bg-rose-500 text-white flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                Stop Voice
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onTestEmotion(emotion, true)}
                className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center gap-1 cursor-pointer"
              >
                <Volume2 className="w-3 h-3" />
                Speak Test
              </button>
            )}
          </div>
        </div>

        {/* Studio Controls */}
        <div className="lg:col-span-7 space-y-4">
          {/* Edit Active Character Details */}
          <div className="p-4 rounded-2xl bg-slate-950/24 border border-white/15 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Pencil className="w-4 h-4 text-sky-300" />
              Edit Character Profile
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-white/70 mb-1">Character Name</label>
                <input
                  type="text"
                  value={character.name}
                  maxLength={28}
                  onChange={(e) =>
                    onUpdateCharacter({
                      ...character,
                      name: e.target.value,
                    })
                  }
                  placeholder="Enter character name..."
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950/35 border border-white/20 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-white/70 mb-1">Stage Framing Mode</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'cutout', label: 'Cutout', isCutout: true },
                      { id: 'portrait', label: 'Portrait', isCutout: false },
                      { id: 'scene', label: 'Scene', isCutout: false },
                    ] as const
                  ).map((mode) => {
                    const active = (character.framing || 'portrait') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          onUpdateCharacter({
                            ...character,
                            framing: mode.id,
                            isCutout: mode.isCutout,
                          });
                          onToast('Framing updated', `${character.name} set to ${mode.label} mode.`, 'info');
                        }}
                        className={`py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'accent-bg text-white'
                            : 'bg-white/12 hover:bg-white/20 text-white/85'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Changeable Character Gallery */}
          <div className="p-4 rounded-2xl bg-slate-950/24 border border-white/15 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Change Anime Character</h3>
              <button
                type="button"
                onClick={onResetBuiltin}
                className="text-xs text-white/75 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset calibration
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {characters.map((item) => {
                const active = item.id === character.id;
                return (
                  <div
                    key={item.id}
                    className={`group relative rounded-xl overflow-hidden border transition-all ${
                      active
                        ? 'border-white ring-2 ring-blue-400/75'
                        : 'border-white/20 hover:border-white/45'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCharacter(item.id);
                        onToast('Character switched', `${item.name} is now active.`, 'success');
                      }}
                      className="w-full text-left cursor-pointer block"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-gradient-to-b from-slate-800/60 to-slate-950/80">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-950/55 flex items-center justify-between gap-1">
                        <span className="text-xs font-medium text-white truncate">{item.name}</span>
                        {active && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                      </div>
                    </button>
                    {!item.isBuiltin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCharacter(item.id);
                        }}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/70 hover:bg-rose-600 text-white/90 flex items-center justify-center cursor-pointer"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Calibration Tool: Auto-Detect + Click-to-place + Drag + Fine-tune Sliders + Scale */}
          <div className="p-4 rounded-2xl bg-slate-950/24 border border-white/15 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-sky-300" />
                Calibrate Face &amp; Hand Points
              </h3>
              <span className="text-[11px] text-white/65">Drag dots or click Auto-Detect</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {CALIB_LABELS.map((btn) => {
                const isPlacing = calibTarget === btn.id;
                const isSelected = selectedPoint === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      setSelectedPoint(btn.id);
                      setShowMarkers(true);
                      setCalibTarget(isPlacing ? null : btn.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors flex items-center gap-1.5 ${
                      isPlacing
                        ? 'accent-bg text-white ring-2 ring-white/50'
                        : isSelected
                          ? 'bg-white/22 text-white border border-white/30'
                          : 'bg-white/12 hover:bg-white/20 text-white/85'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${btn.dot}`} />
                    {btn.label}
                  </button>
                );
              })}
            </div>

            {/* Fine-tune X / Y sliders + Eye / Mouth feature scale */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <div className="flex items-center justify-between text-[11px] text-white/75 mb-1">
                  <span>{CALIB_LABELS.find((c) => c.id === selectedPoint)?.short} X Position</span>
                  <span className="font-mono-tabular">{activePointValue.x}%</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={98}
                  step={0.5}
                  value={activePointValue.x}
                  onChange={(e) => updateSelectedAxis('x', Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-white/75 mb-1">
                  <span>{CALIB_LABELS.find((c) => c.id === selectedPoint)?.short} Y Position</span>
                  <span className="font-mono-tabular">{activePointValue.y}%</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={98}
                  step={0.5}
                  value={activePointValue.y}
                  onChange={(e) => updateSelectedAxis('y', Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-white/75 mb-1">
                  <span>Eye Blink &amp; Catchlight Size</span>
                  <span className="font-mono-tabular">{eyeScale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.55}
                  step={0.05}
                  value={eyeScale}
                  onChange={(e) =>
                    onUpdateCharacter({
                      ...character,
                      calibration: { ...character.calibration, eyeScale: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-white/75 mb-1">
                  <span>Mouth Lip-Sync Size</span>
                  <span className="font-mono-tabular">{mouthScale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={1.5}
                  step={0.05}
                  value={mouthScale}
                  onChange={(e) =>
                    onUpdateCharacter({
                      ...character,
                      calibration: { ...character.calibration, mouthScale: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-rose-400 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Reaction & Lip-Sync tester */}
          <div className="p-4 rounded-2xl bg-slate-950/24 border border-white/15 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <UserRound className="w-4 h-4 text-sky-300" />
                Test Expressions &amp; Viseme Lip Sync
              </h3>
              <span className="text-[11px] text-white/65">Updates preview &amp; voice</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {EMOTIONS.map((emo) => {
                const active = emotion === emo;
                return (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => onTestEmotion(emo, true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer transition-colors ${
                      active
                        ? 'accent-bg text-white'
                        : 'bg-white/12 hover:bg-white/22 text-white'
                    }`}
                  >
                    {emo}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upload / Drag-drop */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void loadFile(file);
            }}
            className={`p-4 rounded-2xl border border-dashed text-center transition-colors ${
              dragOver
                ? 'border-sky-300 bg-sky-500/15'
                : 'border-white/25 bg-slate-950/22 hover:bg-slate-950/32'
            }`}
          >
            <Upload className="w-5 h-5 text-white/80 mx-auto mb-1.5" />
            <p className="text-sm font-medium text-white">
              Upload Custom Character (Transparent PNG / JPG / WebP)
            </p>
            <p className="text-xs text-white/65 mt-0.5">
              Auto-detects eyes, lips &amp; hand landmarks immediately on upload
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = '';
                if (file) void loadFile(file);
              }}
            />
            <input
              ref={live2dRef}
              type="file"
              accept=".json,.model3.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = '';
                if (file) void loadLive2DModelJson(file);
              }}
            />
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-4 py-1.5 rounded-lg accent-bg hover:brightness-110 text-xs font-medium text-white cursor-pointer"
              >
                Choose image
              </button>
              <button
                type="button"
                onClick={() => live2dRef.current?.click()}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                Inspect Live2D .model3.json
              </button>
            </div>
            {(live2dStatus || character.live2dMeta) && (
              <div className="mt-3 p-2.5 rounded-xl bg-slate-950/40 border border-white/15 text-left text-[11.5px] text-white/85">
                <p className="font-semibold text-sky-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Live2D Manifest: {live2dStatus?.name ?? character.live2dMeta?.modelName}
                </p>
                <p className="mt-0.5 text-white/70">
                  {live2dStatus?.expressions ?? character.live2dMeta?.expressions ?? 0} expressions ·{' '}
                  {live2dStatus?.motions ?? character.live2dMeta?.motions ?? 0} motion groups · Physics{' '}
                  {(live2dStatus?.physics ?? character.live2dMeta?.physics) ? 'enabled' : 'none'} (Desktop Cubism Core renders .moc3 in Zorin OS Electron).
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
