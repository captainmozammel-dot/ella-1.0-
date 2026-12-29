import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  SendHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterProfile, EmotionTag, VisemeState } from '../types';
import { normalizeCalibration, sampleCharacterSkinTone } from '../utils/characterSkin';

interface FloatingPetProps {
  character: CharacterProfile;
  emotion: EmotionTag;
  bubbleText: string;
  isSpeaking: boolean;
  speechEnergy: number;
  viseme: VisemeState;
  isListening: boolean;
  isSending: boolean;
  onSend: (text: string) => void;
  onToggleMic: () => void;
  onSpeak: () => void;
  onStopSpeaking: () => void;
  onPoke: () => void;
  onExpand: () => void;
  onClose: () => void;
}

export const FloatingPet: React.FC<FloatingPetProps> = ({
  character,
  emotion,
  bubbleText,
  isSpeaking,
  speechEnergy,
  viseme,
  isListening,
  isSending,
  onSend,
  onToggleMic,
  onSpeak,
  onStopSpeaking,
  onPoke,
  onExpand,
  onClose,
}) => {
  const [pos, setPos] = useState(() => ({
    x: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 310) : 32,
    y: 72,
  }));
  const [compactSize, setCompactSize] = useState(false);
  const [frameless, setFrameless] = useState(false);
  const [showInput, setShowInput] = useState(true);
  const [draft, setDraft] = useState('');

  const cardWidth = compactSize ? 216 : 268;
  const canvasW = cardWidth - (frameless ? 0 : 20);
  const canvasH = compactSize ? 240 : 300;

  const dragging = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgReady, setImgReady] = useState(false);

  const animRef = useRef({
    isSpeaking,
    speechEnergy,
    viseme,
    emotion,
    calibration: character.calibration,
    framing: character.framing || 'portrait',
    gazeX: 0,
    gazeY: 0,
    targetPx: 0,
    targetPy: 0,
    mouthOpen: 0,
    mouthWide: 0.35,
    mouthRound: 0,
    speakingAmt: 0,
    blinkStart: 0,
    nextBlinkAt: 2600,
    skin: { r: 246, g: 222, b: 214 },
  });

  animRef.current.isSpeaking = isSpeaking;
  animRef.current.speechEnergy = speechEnergy;
  animRef.current.viseme = viseme;
  animRef.current.emotion = emotion;
  animRef.current.calibration = character.calibration;
  animRef.current.framing = character.framing || 'portrait';

  // Clamp floating window cleanly inside viewport on resize or size switch
  useEffect(() => {
    const clampPos = () => {
      setPos((prev) => ({
        x: Math.max(8, Math.min(window.innerWidth - cardWidth - 8, prev.x)),
        y: Math.max(8, Math.min(window.innerHeight - (canvasH + 140), prev.y)),
      }));
    };
    clampPos();
    window.addEventListener('resize', clampPos);
    return () => window.removeEventListener('resize', clampPos);
  }, [cardWidth, canvasH]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      animRef.current.targetPx = (e.clientX / w - 0.5) * 2;
      animRef.current.targetPy = (e.clientY / h - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  useEffect(() => {
    setImgReady(false);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      animRef.current.skin = sampleCharacterSkinTone(img, animRef.current.calibration);
      setImgReady(true);
    };
    img.src = character.imageUrl;
  }, [character.imageUrl]);

  useEffect(() => {
    if (imgRef.current && imgReady) {
      animRef.current.skin = sampleCharacterSkinTone(imgRef.current, character.calibration);
    }
  }, [character.calibration, imgReady]);

  // Synced mini live-2D renderer inside the floating window
  useEffect(() => {
    if (!imgReady || !imgRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvasW * dpr;
    canvas.height = canvasH * dpr;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const st = animRef.current;
      const elapsed = now - start;
      const img = imgRef.current!;
      const imgW = img.naturalWidth || 422;
      const imgH = img.naturalHeight || 660;

      st.gazeX += (st.targetPx - st.gazeX) * 0.12;
      st.gazeY += (st.targetPy - st.gazeY) * 0.12;
      st.speakingAmt += ((st.isSpeaking ? 1 : 0) - st.speakingAmt) * 0.25;

      const targetOpen = st.isSpeaking
        ? Math.min(1, st.viseme.open * (0.75 + 0.35 * st.speechEnergy))
        : 0;
      st.mouthOpen += (targetOpen - st.mouthOpen) * 0.48;
      st.mouthWide += ((st.isSpeaking ? st.viseme.wide : 0.45) - st.mouthWide) * 0.38;
      st.mouthRound += ((st.isSpeaking ? st.viseme.round : 0) - st.mouthRound) * 0.38;

      let blink = 0;
      if (elapsed >= st.nextBlinkAt && st.blinkStart === 0) {
        st.blinkStart = elapsed;
      }
      if (st.blinkStart > 0) {
        const dt = elapsed - st.blinkStart;
        if (dt < 165) {
          blink = Math.sin((dt / 165) * Math.PI);
        } else {
          st.blinkStart = 0;
          st.nextBlinkAt = elapsed + 2800 + Math.random() * 2000;
        }
      }

      // Cover scaling anchored cleanly to calibrated face center
      const normCal = normalizeCalibration(st.calibration);
      const scale = Math.max(canvasW / imgW, canvasH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const faceCenterU = ((normCal.leftEye.x + normCal.rightEye.x) * 0.5) / 100;
      const dx = Math.min(0, Math.max(canvasW - drawW, canvasW * 0.5 - faceCenterU * drawW));
      const dy = Math.min(0, Math.max(canvasH - drawH, (canvasH - drawH) * 0.15));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const lx = dx + (normCal.leftEye.x / 100) * drawW;
      const ly = dy + (normCal.leftEye.y / 100) * drawH;
      const rx = dx + (normCal.rightEye.x / 100) * drawW;
      const ry = dy + (normCal.rightEye.y / 100) * drawH;
      const mx = dx + (normCal.mouth.x / 100) * drawW;
      const my = dy + (normCal.mouth.y / 100) * drawH;

      const tilt = Math.atan2(ry - ly, rx - lx);
      const eyeDist = Math.max(16, Math.hypot(rx - lx, ry - ly));
      const eScale = (eyeDist / 72) * normCal.eyeScale;
      const mScale = (eyeDist / 72) * normCal.mouthScale;

      if (blink < 0.5) {
        const alpha = (1 - blink * 1.8) * 0.45;
        const glint = (ex: number, ey: number) => {
          const gx = ex + (-2 + st.gazeX * 3) * eScale;
          const gy = ey + (-2 + st.gazeY * 2) * eScale;
          const grad = ctx.createRadialGradient(gx, gy, 0.2, gx, gy, 4.4 * eScale);
          grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(gx, gy, 4.4 * eScale, 0, Math.PI * 2);
          ctx.fill();
        };
        glint(lx, ly);
        glint(rx, ry);
      }

      if (blink > 0.025) {
        const lid = (ex: number, ey: number) => {
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(tilt);
          const ew = 17.5 * eScale;
          const eh = 13.5 * eScale;
          const lidBottom = -eh * 0.68 + blink * eh * 1.18;

          ctx.beginPath();
          ctx.ellipse(0, 0, ew * 1.06, eh * 1.02, 0, 0, Math.PI * 2);
          ctx.clip();

          const lidGrad = ctx.createLinearGradient(0, -eh, 0, lidBottom + 4 * eScale);
          lidGrad.addColorStop(0, `rgba(${st.skin.r},${st.skin.g},${st.skin.b},0.99)`);
          lidGrad.addColorStop(0.85, `rgba(${st.skin.r},${st.skin.g},${st.skin.b},0.98)`);
          lidGrad.addColorStop(1, `rgba(${st.skin.r},${st.skin.g},${st.skin.b},0.85)`);

          ctx.fillStyle = lidGrad;
          ctx.beginPath();
          ctx.moveTo(-ew * 1.1, -eh * 1.2);
          ctx.lineTo(ew * 1.1, -eh * 1.2);
          ctx.lineTo(ew * 1.1, lidBottom);
          ctx.quadraticCurveTo(0, lidBottom + 2.8 * blink * eScale, -ew * 1.1, lidBottom);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = `rgba(38,20,30,${Math.min(0.95, 0.45 + 0.55 * blink)})`;
          ctx.lineWidth = Math.max(1.4, (2 + 0.5 * blink) * eScale);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-ew * 0.92, lidBottom - 0.5 * eScale);
          ctx.quadraticCurveTo(
            0,
            lidBottom + (3.6 * blink - 1.4 * (1 - blink)) * eScale,
            ew * 0.92,
            lidBottom - 0.3 * eScale
          );
          ctx.stroke();
          ctx.restore();
        };
        lid(lx, ly);
        lid(rx, ry);
      }

      if (st.mouthOpen > 0.035 && st.speakingAmt > 0.04) {
        const roundScale = 1 - st.mouthRound * 0.42;
        const wideBoost = 1 + st.mouthWide * 0.3;
        const openH = (1.3 + st.mouthOpen * 6.5) * mScale;
        const openW = (5.2 + st.mouthOpen * 2.4) * wideBoost * roundScale * mScale;
        const alpha = Math.min(1, st.speakingAmt * 1.18);

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(tilt);

        const halo = ctx.createRadialGradient(0, 0, openW * 0.35, 0, 0, openW * 1.55);
        halo.addColorStop(0, `rgba(${st.skin.r},${st.skin.g},${st.skin.b},${0.96 * alpha})`);
        halo.addColorStop(0.68, `rgba(${st.skin.r},${st.skin.g},${st.skin.b},${0.82 * alpha})`);
        halo.addColorStop(1, `rgba(${st.skin.r},${st.skin.g},${st.skin.b},0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.ellipse(0, 0, openW * 1.5, Math.max(openH * 1.35, 5 * eScale), 0, 0, Math.PI * 2);
        ctx.fill();

        const buildMouth = () => {
          ctx.beginPath();
          ctx.moveTo(-openW, -openH * 0.14);
          ctx.quadraticCurveTo(0, -openH * 0.66, openW, -openH * 0.14);
          ctx.quadraticCurveTo(openW * 0.85, openH * 0.88, 0, openH * 0.96);
          ctx.quadraticCurveTo(-openW * 0.85, openH * 0.88, -openW, -openH * 0.14);
          ctx.closePath();
        };

        ctx.save();
        buildMouth();
        ctx.fillStyle = `rgba(98,30,44,${0.95 * alpha})`;
        ctx.fill();
        ctx.clip();

        if (st.mouthWide > 0.45 && openH > 2.2 * eScale) {
          ctx.fillStyle = `rgba(255,248,249,${0.86 * alpha})`;
          ctx.fillRect(-openW, -openH * 0.72, openW * 2, openH * 0.56);
        }
        if (openH > 2.8 * eScale) {
          ctx.fillStyle = `rgba(222,114,128,${0.85 * alpha})`;
          ctx.beginPath();
          ctx.ellipse(0, openH * 0.62, openW * 0.72, openH * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        ctx.strokeStyle = `rgba(90,32,42,${0.9 * alpha})`;
        ctx.lineWidth = Math.max(1.2, 1.4 * eScale);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-openW * 0.98, -openH * 0.12);
        ctx.quadraticCurveTo(0, -openH * 0.66, openW * 0.98, -openH * 0.12);
        ctx.stroke();

        ctx.restore();
      }

      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [imgReady, canvasW, canvasH]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    dragging.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const dx = e.clientX - dragging.current.startX;
    const dy = e.clientY - dragging.current.startY;
    if (Math.hypot(dx, dy) > 4) {
      dragging.current.moved = true;
    }
    setPos({
      x: Math.max(8, Math.min(window.innerWidth - cardWidth - 8, dragging.current.origX + dx)),
      y: Math.max(8, Math.min(window.innerHeight - (canvasH + 140), dragging.current.origY + dy)),
    });
  };

  const handlePointerUp = (isStageTap = false) => {
    const wasTap = dragging.current && !dragging.current.moved;
    dragging.current = null;
    if (wasTap && isStageTap) {
      animRef.current.blinkStart = performance.now();
      onPoke();
    }
  };

  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    onSend(trimmed);
    setDraft('');
  };

  return (
    <div
      className={`fixed z-[80] text-white select-none transition-shadow ${
        frameless
          ? 'bg-transparent'
          : 'glass-panel-strong rounded-3xl p-2.5 shadow-2xl'
      }`}
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${cardWidth}px`,
      }}
    >
      {/* Top Drag Header */}
      <div
        className={`flex items-center justify-between gap-1.5 pb-2 px-1 cursor-grab active:cursor-grabbing ${
          frameless ? 'rounded-full bg-black/50 backdrop-blur-md px-2.5 py-1 mb-1.5 border border-white/15' : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => handlePointerUp(false)}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isSpeaking
                ? 'bg-sky-400 animate-pulse'
                : isListening
                  ? 'bg-rose-400 animate-pulse'
                  : 'bg-emerald-400'
            }`}
          />
          <span className="text-[11px] font-medium text-white/90 truncate">
            {character.name} · {isSpeaking ? 'Speaking' : emotion}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setFrameless((v) => !v)}
            className={`p-1 rounded-md cursor-pointer transition-colors ${
              frameless ? 'text-sky-300 bg-white/15' : 'text-white/65 hover:text-white'
            }`}
            title={frameless ? 'Show glass window frame' : 'Transparent floating pet mode'}
            aria-label="Toggle transparent pet mode"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCompactSize((v) => !v)}
            className="p-1 rounded-md text-white/65 hover:text-white cursor-pointer"
            title={compactSize ? 'Larger floating view' : 'Compact floating view'}
            aria-label="Toggle floating window size"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowInput((v) => !v)}
            className={`p-1 rounded-md cursor-pointer ${
              showInput ? 'text-sky-300' : 'text-white/65 hover:text-white'
            }`}
            title="Toggle quick chat"
            aria-label="Toggle quick chat"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onExpand}
            className="p-1 rounded-md text-white/65 hover:text-white cursor-pointer"
            title="Expand back to dashboard"
            aria-label="Return to dashboard"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-white/65 hover:text-rose-300 cursor-pointer"
            title="Close floating window"
            aria-label="Close floating mode"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Synced Live Portrait Canvas (draggable + click to poke) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => handlePointerUp(true)}
        className={`relative rounded-2xl overflow-hidden cursor-grab active:cursor-grabbing ${
          frameless ? 'bg-transparent' : 'bg-black/25 border border-white/15'
        }`}
        style={{ width: `${canvasW}px`, height: `${canvasH}px` }}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Voice / Replay pill */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <button
            type="button"
            onClick={isSpeaking ? onStopSpeaking : onSpeak}
            className="w-7 h-7 rounded-full bg-black/50 hover:bg-black/70 border border-white/20 flex items-center justify-center text-white cursor-pointer"
            title={isSpeaking ? 'Stop speaking' : 'Speak bubble aloud'}
            aria-label={isSpeaking ? 'Stop speaking' : 'Speak bubble aloud'}
          >
            {isSpeaking ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Floating Speech Bubble */}
        <div className="absolute inset-x-2 bottom-2 rounded-xl bg-black/62 backdrop-blur-md px-2.5 py-1.5 border border-white/18 pointer-events-none">
          <p className="text-[11px] leading-snug text-white/95 line-clamp-2">
            {isSending ? 'Thinking...' : bubbleText}
          </p>
        </div>
      </div>

      {/* Quick Bilingual Chat & Mic Bar */}
      {showInput && (
        <div
          className={`mt-2 flex items-center gap-1.5 ${
            frameless ? 'p-1.5 rounded-2xl bg-black/55 backdrop-blur-md border border-white/15' : ''
          }`}
        >
          <button
            type="button"
            onClick={onToggleMic}
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
              isListening
                ? 'bg-rose-500 text-white'
                : 'bg-white/15 hover:bg-white/25 text-white/90'
            }`}
            title={isListening ? 'Stop voice input' : 'Speak in EN / বাংলা'}
            aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
          >
            {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Ask Ella (EN / বাংলা)..."
            className="flex-1 min-w-0 bg-black/32 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-white/35"
          />
          <button
            type="button"
            onClick={submit}
            disabled={isSending}
            className="w-7 h-7 rounded-lg accent-bg hover:brightness-110 disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Send quick message"
          >
            <SendHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
