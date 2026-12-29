import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ExternalLink,
  Home,
  LayoutGrid,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize2,
  Minus,
  Palette,
  PictureInPicture2,
  Plus,
  ScanSearch,
  Settings,
  Smartphone,
  Square,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ACCENT_COLORS,
  BUILTIN_CHARACTERS,
  DEFAULT_CONFIG,
  DEFAULT_MEMORIES,
  DEFAULT_NEWS,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_WEATHER,
  THEME_PRESETS,
} from './data/defaults';
import type {
  AlarmItem,
  AndroidAppEntry,
  CharacterProfile,
  ChatMessage,
  ConfirmModalState,
  ConnectionStatus,
  DockMode,
  EllaConfig,
  EmotionTag,
  IncomingCallState,
  MemoryItem,
  NavPage,
  NewsItem,
  NoteItem,
  NotificationItem,
  PermissionActionRequest,
  ScheduleEvent,
  TaskItem,
  ToastItem,
  VisemeState,
  WeatherData,
  WidgetId,
} from './types';
import { checkServerHealth, fetchCityWeather, sendChatMessage } from './utils/aiClient';
import {
  ANDROID_APPS_CATALOG,
  dispatchAndroidAlarm,
  dispatchCrossPlatformMessage,
  dispatchLaunchAndroidApp,
  isAndroidTVDevice,
} from './utils/androidBridge';
import {
  createSpeechStreamSession,
  prewarmAudio,
  speakWithNaturalBangla,
  stopSpeaking,
  type SpeechStreamSession,
} from './utils/banglaSpeech';
import { detectUserEmotion, inferReplyEmotion } from './utils/emotionAndLipSync';
import {
  matchOfflineCommand,
  playOfflineRingtone,
  stopOfflineRingtone,
} from './utils/offlineEngine';
import { sanitizeApiKey } from './utils/sanitize';
import { installTvDpadNavigation } from './utils/tvNavigation';
import { startVoiceListener, type VoiceListenerHandle } from './utils/voiceListener';
import { Sidebar } from './components/Sidebar';
import { CharacterStage } from './components/CharacterStage';
import { RightWidgets } from './components/RightWidgets';
import { ChatDock } from './components/ChatDock';
import { ThemePanel } from './components/ThemePanel';
import { FloatingPet } from './components/FloatingPet';
import { LiveCallHud } from './components/LiveCallHud';
import { CircleToSearchModal } from './components/CircleToSearchModal';
import { PermissionAuthModal } from './components/PermissionAuthModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWABadges';
import {
  AlarmRingingOverlay,
  DeviceLockedOverlay,
  IncomingCallOverlay,
  SessionShutdownOverlay,
  SleepModeOverlay,
} from './components/OfflineOverlays';
import { ConfirmModal, ToastContainer } from './components/ToastContainer';
import { WidgetLayoutManager } from './components/WidgetLayoutManager';
import { ChatPage } from './components/pages/ChatPage';
import { NewsPage } from './components/pages/NewsPage';
import { WeatherPage } from './components/pages/WeatherPage';
import { MemoryPage } from './components/pages/MemoryPage';
import { DesktopAssistantPage } from './components/pages/DesktopAssistantPage';
import { CharacterStudioPage } from './components/pages/CharacterStudioPage';
import { VoiceSettingsPage } from './components/pages/VoiceSettingsPage';
import { ApiConfigPage } from './components/pages/ApiConfigPage';
import { AppSettingsPage } from './components/pages/AppSettingsPage';
import { SystemInfoPage } from './components/pages/SystemInfoPage';
import { NotificationsPage } from './components/pages/NotificationsPage';

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly so UI stays responsive
  }
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const POKE_LINES = [
  { emotion: 'happy' as EmotionTag, text: "Hello! I'm Ella! How can I help you today? ♡" },
  { emotion: 'warm' as EmotionTag, text: 'হ্যালো কায়সিন! আমি এলা — বলো, বাংলায় নাকি ইংরেজিতে কথা বলবে?' },
  { emotion: 'curious' as EmotionTag, text: 'Ready to connect your local Qwen model whenever you paste the terminal output!' },
  { emotion: 'calm' as EmotionTag, text: 'Everything is calm and ready on your desktop.' },
];

export default function App() {
  const [config, setConfig] = useState<EllaConfig>(() => ({
    ...DEFAULT_CONFIG,
    ...loadStorage<Partial<EllaConfig>>('ella.config.v1', {}),
  }));
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [dockMode, setDockMode] = useState<DockMode>('chat');
  const [showThemePanel, setShowThemePanel] = useState(true);
  const [floatingMode, setFloatingMode] = useState(false);
  const [stageFullscreen, setStageFullscreen] = useState(false);
  const [isCallActive, setIsCallActive] = useState(false);
  const [hiddenWidgets, setHiddenWidgets] = useState<WidgetId[]>(() =>
    loadStorage<WidgetId[]>('ella.hiddenWidgets.v1', [])
  );
  const [layoutSizes, setLayoutSizes] = useState<{
    sidebarWidth: number;
    widgetsWidth: number;
    uiScale: number;
  }>(() => ({
    sidebarWidth: 228,
    widgetsWidth: 336,
    uiScale: 1.0,
    ...loadStorage<{ sidebarWidth?: number; widgetsWidth?: number; uiScale?: number }>(
      'ella.layoutSizes.v1',
      {}
    ),
  }));
  const [widgetManagerOpen, setWidgetManagerOpen] = useState(false);
  const [landscapePanelsOverride, setLandscapePanelsOverride] = useState(false);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
    isCoarse:
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)').matches
        : false,
  }));

const CALIB_VERSION = '3';

  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    loadStorage<MemoryItem[]>('ella.memories.v1', DEFAULT_MEMORIES)
  );
  const [characters, setCharacters] = useState<CharacterProfile[]>(() => {
    const saved = loadStorage<CharacterProfile[]>('ella.characters.v1', []);
    const storedCalibVer = loadStorage<string>('ella.calibVersion.v1', '1');
    const refreshCalib = storedCalibVer !== CALIB_VERSION;
    if (refreshCalib) {
      window.localStorage.setItem('ella.calibVersion.v1', JSON.stringify(CALIB_VERSION));
    }
    if (!Array.isArray(saved) || saved.length === 0) return BUILTIN_CHARACTERS;
    const byId = new Map(saved.map((c) => [c.id, c]));
    const mergedBuiltins = BUILTIN_CHARACTERS.map((b) => {
      const existing = byId.get(b.id);
      if (!existing) return b;
      return {
        ...b,
        calibration: refreshCalib ? b.calibration : existing.calibration || b.calibration,
        live2dMeta: existing.live2dMeta,
      };
    });
    const customOnly = saved.filter((c) => !c.isBuiltin);
    return [...mergedBuiltins, ...customOnly];
  });
  const [activeCharacterId, setActiveCharacterId] = useState<string>(() => {
    const savedId = loadStorage<string>('ella.activeCharacterId.v1', BUILTIN_CHARACTERS[0].id);
    const migratedHero = window.localStorage.getItem('ella.heroFinalV3.v1');
    if (!migratedHero) {
      window.localStorage.setItem('ella.heroFinalV3.v1', '1');
      if (
        savedId === 'builtin-ella' ||
        savedId === 'builtin-ella-cutout' ||
        savedId === 'builtin-ella-sakura'
      ) {
        return BUILTIN_CHARACTERS[0].id;
      }
    }
    if (savedId === 'builtin-ella' || savedId === 'builtin-ella-cutout') {
      return BUILTIN_CHARACTERS[0].id;
    }
    return savedId;
  });
  const character = useMemo(
    () => characters.find((c) => c.id === activeCharacterId) || characters[0] || BUILTIN_CHARACTERS[0],
    [characters, activeCharacterId]
  );

  const [news, setNews] = useState<NewsItem[]>(DEFAULT_NEWS);
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [weather, setWeather] = useState<WeatherData>(DEFAULT_WEATHER);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    loadStorage<NotificationItem[]>('ella.notifications.v1', DEFAULT_NOTIFICATIONS)
  );

  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadStorage<ChatMessage[]>('ella.messages.v1', [
      {
        id: 'welcome-1',
        role: 'assistant',
        emotion: 'happy',
        content:
          "Hello Kaysin! I'm Ella — your personal desktop AI assistant. I reply in both English and বাংলা. Open API Configuration whenever you're ready to paste your Zorin OS Qwen detection output.",
        timestamp: nowTime(),
      },
    ])
  );
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [emotion, setEmotion] = useState<EmotionTag>('happy');
  const [bubbleText, setBubbleText] = useState("Hello! I'm Ella!\nHow can I help you today? ♡");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechEnergy, setSpeechEnergy] = useState(0);
  const [viseme, setViseme] = useState<VisemeState>({ open: 0, wide: 0.35, round: 0 });
  const [isListening, setIsListening] = useState(false);
  const [connError, setConnError] = useState(false);
  const [serverGeminiReady, setServerGeminiReady] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);
  const [permissionRequest, setPermissionRequest] = useState<PermissionActionRequest | null>(null);
  const [circleSearchOpen, setCircleSearchOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Offline Assistant persistent state (Notes, Alarms, Tasks, Schedule, Calls, Power)
  const [notes, setNotes] = useState<NoteItem[]>(() =>
    loadStorage<NoteItem[]>('ella.notes.v1', [
      {
        id: 'note-welcome',
        title: 'Offline Ready',
        content: 'Notes, alarms, tasks, schedule, and call answering work anytime without internet or an API key.',
        category: 'Personal',
        pinned: true,
        createdAt: new Date().toISOString().slice(0, 10),
      },
    ])
  );
  const [alarms, setAlarms] = useState<AlarmItem[]>(() =>
    loadStorage<AlarmItem[]>('ella.alarms.v1', [
      { id: 'al-1', time24: '07:30', label: 'Morning Wake Up', enabled: false, repeat: 'Daily' },
    ])
  );
  const [tasks, setTasks] = useState<TaskItem[]>(() =>
    loadStorage<TaskItem[]>('ella.tasks.v1', [
      {
        id: 'tsk-1',
        title: 'Try Circle to Search or Android Hub',
        dueDate: new Date().toISOString().slice(0, 10),
        completed: false,
        priority: 'normal',
      },
    ])
  );
  const [schedule, setSchedule] = useState<ScheduleEvent[]>(() =>
    loadStorage<ScheduleEvent[]>('ella.schedule.v1', [
      {
        id: 'sch-1',
        title: 'Daily Assistant Check-In',
        date: new Date().toISOString().slice(0, 10),
        time: '10:00',
      },
    ])
  );
  const [incomingCall, setIncomingCall] = useState<IncomingCallState | null>(null);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const [isSleeping, setIsSleeping] = useState(false);
  const [isSessionShutdown, setIsSessionShutdown] = useState(false);
  const [isDeviceLocked, setIsDeviceLocked] = useState(false);

  const lastActivityRef = useRef(Date.now());
  const lastFiredMinuteRef = useRef('');
  const pokeIdxRef = useRef(0);
  const voiceHandleRef = useRef<VoiceListenerHandle | null>(null);

  useEffect(() => {
    if (!window.localStorage.getItem('ella.animeTeenVoiceV2')) {
      window.localStorage.setItem('ella.animeTeenVoiceV2', '1');
      setConfig((prev) => ({
        ...prev,
        neuralVoice: !prev.neuralVoice || prev.neuralVoice === 'Kore' ? 'Leda' : prev.neuralVoice,
        voicePitch: prev.voicePitch <= 1.1 ? 1.14 : prev.voicePitch,
        voiceRate: prev.voiceRate >= 0.99 && prev.voiceRate <= 1.02 ? 0.95 : prev.voiceRate,
        banglaVoiceRate: prev.banglaVoiceRate >= 0.97 && prev.banglaVoiceRate <= 1.0 ? 0.92 : prev.banglaVoiceRate,
      }));
    }
    void checkServerHealth().then((ready) => {
      setServerGeminiReady(ready);
      if (ready && !window.localStorage.getItem('ella.cloudReadyV1')) {
        window.localStorage.setItem('ella.cloudReadyV1', '1');
        setConfig((prev) =>
          prev.provider === 'local' &&
          !prev.apiKey &&
          prev.baseURL.includes('127.0.0.1:11434')
            ? {
                ...prev,
                provider: 'cloud',
                baseURL: '/api',
                model: 'gemini-4-hydrogen',
                timeoutMs: 30_000,
              }
            : prev
        );
      }
    });
    return () => {
      voiceHandleRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    saveStorage('ella.config.v1', config);
  }, [config]);
  useEffect(() => {
    saveStorage('ella.memories.v1', memories);
  }, [memories]);
  useEffect(() => {
    saveStorage('ella.characters.v1', characters);
  }, [characters]);
  useEffect(() => {
    saveStorage('ella.activeCharacterId.v1', activeCharacterId);
  }, [activeCharacterId]);
  useEffect(() => {
    saveStorage('ella.notifications.v1', notifications);
  }, [notifications]);
  useEffect(() => {
    saveStorage('ella.messages.v1', messages.slice(-40));
  }, [messages]);
  useEffect(() => {
    saveStorage('ella.notes.v1', notes);
  }, [notes]);
  useEffect(() => {
    saveStorage('ella.alarms.v1', alarms);
  }, [alarms]);
  useEffect(() => {
    saveStorage('ella.tasks.v1', tasks);
  }, [tasks]);
  useEffect(() => {
    saveStorage('ella.schedule.v1', schedule);
  }, [schedule]);
  useEffect(() => {
    saveStorage('ella.hiddenWidgets.v1', hiddenWidgets);
  }, [hiddenWidgets]);
  useEffect(() => {
    saveStorage('ella.layoutSizes.v1', layoutSizes);
  }, [layoutSizes]);

  // Apply root rem scaling cleanly without breaking position:fixed overlays
  useEffect(() => {
    const scale = Math.max(0.8, Math.min(1.2, layoutSizes.uiScale || 1));
    document.documentElement.style.fontSize = `${Math.round(16 * scale * 10) / 10}px`;
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [layoutSizes.uiScale]);

  // Track viewport orientation & pointer type for automatic Phone Portrait / Landscape behavior
  useEffect(() => {
    const updateViewport = () => {
      setViewport({
        w: window.innerWidth,
        h: window.innerHeight,
        isCoarse:
          typeof window.matchMedia === 'function'
            ? window.matchMedia('(pointer: coarse)').matches
            : false,
      });
    };
    const onFullscreenChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, []);

  const isPortrait = viewport.h > viewport.w;
  const isPhonePortrait = isPortrait && viewport.w < 1024;
  const isPhoneLandscape =
    viewport.w > viewport.h &&
    (viewport.h <= 560 || (viewport.isCoarse && viewport.w <= 960));

  // Reset manual landscape panel reveal whenever device leaves phone horizontal mode
  useEffect(() => {
    if (!isPhoneLandscape && landscapePanelsOverride) {
      setLandscapePanelsOverride(false);
    }
  }, [isPhoneLandscape, landscapePanelsOverride]);

  // Auto-hide floating ThemePanel when entering phone portrait so all widgets stay hidden
  useEffect(() => {
    if (isPhonePortrait) {
      setShowThemePanel(false);
    }
  }, [isPhonePortrait]);

  const effectiveFullscreen =
    stageFullscreen || (isPhoneLandscape && !landscapePanelsOverride && activePage === 'dashboard');

  const hideWidget = useCallback((id: WidgetId) => {
    setHiddenWidgets((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const restoreWidget = useCallback((id: WidgetId) => {
    setHiddenWidgets((prev) => prev.filter((item) => item !== id));
  }, []);

  const toggleWidget = useCallback((id: WidgetId) => {
    setHiddenWidgets((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const toggleNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore if browser blocks fullscreen without direct user gesture support
    }
  }, []);

  const startResizeDrag = useCallback(
    (side: 'left' | 'right', startX: number) => {
      const startVal = side === 'left' ? layoutSizes.sidebarWidth : layoutSizes.widgetsWidth;
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        setLayoutSizes((prev) =>
          side === 'left'
            ? { ...prev, sidebarWidth: Math.max(176, Math.min(310, Math.round(startVal + dx))) }
            : { ...prev, widgetsWidth: Math.max(256, Math.min(460, Math.round(startVal - dx))) }
        );
      };

      const onUp = () => {
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [layoutSizes.sidebarWidth, layoutSizes.widgetsWidth]
  );

  const hasAnyRightWidget = useMemo(
    () =>
      (['clock', 'weather', 'news', 'system', 'notifications'] as WidgetId[]).some(
        (id) => !hiddenWidgets.includes(id)
      ),
    [hiddenWidgets]
  );

  const isTvActive = useMemo(() => {
    if (config.tvMode === 'on') return true;
    if (config.tvMode === 'off') return false;
    return isAndroidTVDevice();
  }, [config.tvMode]);

  useEffect(() => {
    const root = document.documentElement;
    const preset = THEME_PRESETS[config.themePreset] || THEME_PRESETS.graphite;
    const accent = ACCENT_COLORS.find((a) => a.hex === config.accentColor) || ACCENT_COLORS[0];
    root.style.setProperty('--glass-bg', preset.bg);
    root.style.setProperty('--glass-bg-strong', preset.bgStrong);
    root.style.setProperty('--glass-border', preset.border);
    root.style.setProperty('--accent', accent.hex);
    root.style.setProperty('--accent-rgb', accent.rgb);
    root.classList.toggle('no-transparency', !config.transparency);
    root.classList.toggle('tv-mode', isTvActive);
  }, [config.themePreset, config.accentColor, config.transparency, isTvActive]);

  // Android TV & Remote D-Pad spatial traversal + Escape/Back handling
  useEffect(() => {
    const cleanupDpad = installTvDpadNavigation(() => config.tvMode !== 'off');
    const onBack = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (circleSearchOpen) setCircleSearchOpen(false);
      else if (permissionRequest) setPermissionRequest(null);
      else if (mobileDrawerOpen) setMobileDrawerOpen(false);
      else if (isCallActive) {
        stopSpeaking();
        setIsCallActive(false);
        setStageFullscreen(false);
      } else if (activePage !== 'dashboard') {
        setActivePage('dashboard');
      }
    };
    window.addEventListener('keydown', onBack);
    return () => {
      cleanupDpad();
      window.removeEventListener('keydown', onBack);
    };
  }, [config.tvMode, circleSearchOpen, permissionRequest, mobileDrawerOpen, isCallActive, activePage]);

  // Power Management: auto-enter offline/sleep state when device is idle
  useEffect(() => {
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const checker = window.setInterval(() => {
      const idleMin = config.idleSleepMinutes ?? 5;
      if (idleMin <= 0 || isSleeping || isSessionShutdown || isCallActive || isSpeaking || isListening || ringingAlarm || incomingCall?.status === 'ringing') {
        return;
      }
      if (Date.now() - lastActivityRef.current >= idleMin * 60_000) {
        voiceHandleRef.current?.stop();
        voiceHandleRef.current = null;
        stopSpeaking();
        setIsListening(false);
        setIsSpeaking(false);
        setIsSleeping(true);
      }
    }, 10_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(checker);
    };
  }, [config.idleSleepMinutes, isSleeping, isSessionShutdown, isCallActive, isSpeaking, isListening, ringingAlarm, incomingCall]);

  // Offline Alarm Clock Monitor (runs without internet/API key)
  useEffect(() => {
    const tick = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (lastFiredMinuteRef.current === hhmm) return;
      const hit = alarms.find((a) => a.enabled && a.time24 === hhmm);
      if (hit) {
        lastFiredMinuteRef.current = hhmm;
        setIsSleeping(false);
        setRingingAlarm(hit);
        playOfflineRingtone('alarm');
        if (hit.repeat === 'Once') {
          setAlarms((prev) => prev.map((x) => (x.id === hit.id ? { ...x, enabled: false } : x)));
        }
      }
    }, 5000);
    return () => window.clearInterval(tick);
  }, [alarms]);

  const addToast = useCallback(
    (title: string, description?: string, tone: ToastItem['tone'] = 'info') => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const pushNotification = useCallback(
    (title: string, detail: string, category: NotificationItem['category'] = 'assistant') => {
      const item: NotificationItem = {
        id: `n-${Date.now()}`,
        title,
        detail,
        timeLabel: 'just now',
        category,
        read: false,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 20));
    },
    []
  );

  const updateConfig = useCallback((patch: Partial<EllaConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const refreshWeather = useCallback(
    async (city = config.city) => {
      setWeatherLoading(true);
      const data = await fetchCityWeather(city, DEFAULT_WEATHER);
      setWeather(data);
      setWeatherLoading(false);
    },
    [config.city]
  );

  useEffect(() => {
    refreshWeather(config.city);
  }, [config.city, refreshWeather]);

  const connectionStatus: ConnectionStatus = useMemo(() => {
    if (connError) return 'error';
    if (config.provider === 'cloud') return serverGeminiReady ? 'online' : 'no-key';
    if (config.provider !== 'local' && !sanitizeApiKey(config.apiKey)) return 'no-key';
    return 'online';
  }, [config.provider, config.apiKey, connError, serverGeminiReady]);

  const speakText = useCallback(
    (text: string) => {
      prewarmAudio();
      speakWithNaturalBangla(text, config, {
        onStart: () => {
          setIsSpeaking(true);
          setSpeechEnergy(0.75);
        },
        onPulse: (energy) => setSpeechEnergy(energy),
        onViseme: (v, energy) => {
          setViseme(v);
          setSpeechEnergy(energy);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setSpeechEnergy(0);
          setViseme({ open: 0, wide: 0.35, round: 0 });
        },
        onUnavailable: () =>
          addToast('Speech unavailable', 'This browser does not support speechSynthesis.', 'warning'),
      });
    },
    [config, addToast]
  );

  const requestPermission = useCallback((req: Omit<PermissionActionRequest, 'id'>) => {
    setPermissionRequest({
      ...req,
      id: `perm-${Date.now()}`,
    });
  }, []);

  const executeShutdownSession = useCallback(() => {
    voiceHandleRef.current?.stop();
    voiceHandleRef.current = null;
    stopSpeaking();
    stopOfflineRingtone();
    setIsListening(false);
    setIsSpeaking(false);
    setIsCallActive(false);
    setStageFullscreen(false);
    setFloatingMode(false);
    setCircleSearchOpen(false);
    setIsSessionShutdown(true);
  }, []);

  const handleLockDeviceAction = useCallback(() => {
    const bridged = window.EllaAndroid?.lockDevice?.();
    if (!bridged) {
      setIsDeviceLocked(true);
    }
    pushNotification('Device Locked', 'Authenticated device lock command executed.', 'system');
    addToast('Device locked', bridged ? 'Native Android lock executed.' : 'Lock screen activated.', 'success');
  }, [addToast, pushNotification]);

  const handleAnswerIncomingCall = useCallback(() => {
    stopOfflineRingtone();
    window.EllaAndroid?.answerCall?.();
    setIncomingCall((prev) =>
      prev ? { ...prev, status: 'answered', startedAt: Date.now() } : null
    );
    addToast('Call answered offline', 'Connected on offline call assistant.', 'success');
  }, [addToast]);

  const handleDeclineIncomingCall = useCallback(() => {
    stopOfflineRingtone();
    window.EllaAndroid?.declineCall?.();
    setIncomingCall(null);
    addToast('Call declined', undefined, 'info');
  }, [addToast]);

  const handleSendMessage = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? input).trim();
      if (!text || isSending) return;

      lastActivityRef.current = Date.now();
      prewarmAudio();
      const shouldSpeak = Boolean(config.voiceEnabled || isCallActive);
      const userEmo = detectUserEmotion(text);

      // 1. Check zero-API-key Offline & Device Command Engine first
      const offline = matchOfflineCommand(text, {
        notes,
        alarms,
        tasks,
        schedule,
        hasRingingCall: incomingCall?.status === 'ringing',
        language: config.language,
      });

      if (offline.handled && offline.reply) {
        const userMsg: ChatMessage = {
          id: `u-${Date.now()}`,
          role: 'user',
          content: text,
          timestamp: nowTime(),
        };
        const assistantMsg: ChatMessage = {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          content: offline.reply,
          emotion: offline.emotion || 'happy',
          timestamp: nowTime(),
          toolCall: offline.action ? { name: `offline:${offline.action.type}`, result: 'Executed locally' } : undefined,
        };
        setInput('');
        setMessages((prev) => [...prev, userMsg, assistantMsg]);
        setEmotion(offline.emotion || 'happy');
        setBubbleText(offline.reply.slice(0, 140));
        if (shouldSpeak) speakText(offline.reply);

        const act = offline.action;
        if (act?.type === 'shutdown') {
          window.setTimeout(() => executeShutdownSession(), shouldSpeak ? 2600 : 400);
        } else if (act?.type === 'sleep') {
          window.setTimeout(() => setIsSleeping(true), 700);
        } else if (act?.type === 'circle-search') {
          setCircleSearchOpen(true);
        } else if (act?.type === 'set-alarm') {
          const item: AlarmItem = {
            id: `al-${Date.now()}`,
            time24: act.time24,
            label: act.label,
            enabled: true,
            repeat: 'Once',
          };
          setAlarms((prev) => [item, ...prev]);
          dispatchAndroidAlarm(act.time24, act.label);
        } else if (act?.type === 'add-note') {
          setNotes((prev) => [
            {
              id: `note-${Date.now()}`,
              title: act.title,
              content: act.content,
              category: 'Quick Note',
              pinned: false,
              createdAt: new Date().toISOString().slice(0, 10),
            },
            ...prev,
          ]);
        } else if (act?.type === 'add-task') {
          setTasks((prev) => [
            {
              id: `tsk-${Date.now()}`,
              title: act.title,
              dueDate: act.dueDate,
              dueTime: act.dueTime,
              completed: false,
              priority: 'normal',
            },
            ...prev,
          ]);
        } else if (act?.type === 'add-schedule') {
          setSchedule((prev) => [
            {
              id: `sch-${Date.now()}`,
              title: act.title,
              date: act.date,
              time: act.time,
            },
            ...prev,
          ]);
        } else if (act?.type === 'answer-call') {
          handleAnswerIncomingCall();
        } else if (act?.type === 'decline-call') {
          handleDeclineIncomingCall();
        } else if (act?.type === 'lock-device') {
          requestPermission({
            kind: 'lock-device',
            title: 'Lock Device Screen',
            description: 'Ella heard your device lock command. Authenticate with PIN or biometric to proceed.',
            targetLabel: 'Lock Device',
            requiresAuth: true,
            details: [{ label: 'Action', value: 'Lock Device Screen' }],
            onApprove: handleLockDeviceAction,
          });
        } else if (act?.type === 'launch-app') {
          const found =
            ANDROID_APPS_CATALOG.find((a) =>
              a.name.toLowerCase().includes(act.appQuery.toLowerCase()) ||
              a.id.toLowerCase() === act.appQuery.toLowerCase()
            ) || ANDROID_APPS_CATALOG[0];
          requestPermission({
            kind: 'launch-app',
            title: `Open ${found.name}?`,
            description: `Allow Ella to launch ${found.name} on your Android device?`,
            targetLabel: found.name,
            requiresAuth: false,
            details: [{ label: 'Package', value: found.packageName }],
            onApprove: () => {
              const res = dispatchLaunchAndroidApp(found);
              addToast(found.name, res.detail, 'success');
            },
          });
        } else if (act?.type === 'send-message') {
          requestPermission({
            kind: 'send-message',
            title: `Send ${act.platform} Message?`,
            description: 'Explicit permission required before composing and sending messages.',
            targetLabel: `Send via ${act.platform}`,
            requiresAuth: false,
            details: [
              { label: 'Platform', value: act.platform },
              { label: 'Recipient', value: act.recipient },
              { label: 'Message', value: act.text },
            ],
            onApprove: () => {
              const res = dispatchCrossPlatformMessage({
                platform: act.platform,
                recipient: act.recipient,
                body: act.text,
              });
              addToast(`${act.platform} ready`, res.detail, 'success');
            },
          });
        }
        return;
      }

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: nowTime(),
      };
      const assistantId = `a-${Date.now() + 1}`;
      const placeholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        emotion: userEmo === 'empathetic' ? 'empathetic' : 'thinking',
        timestamp: nowTime(),
        isStreaming: true,
      };

      setInput('');
      setIsSending(true);
      setEmotion(userEmo === 'empathetic' ? 'empathetic' : 'thinking');
      setBubbleText(userEmo === 'empathetic' ? 'Listening closely...' : 'Thinking...');
      setMessages((prev) => [...prev, userMsg, placeholder]);

      let speechSession: SpeechStreamSession | null = null;
      let spokenCursor = 0;

      if (shouldSpeak) {
        speechSession = createSpeechStreamSession(config, {
          onStart: () => {
            setIsSpeaking(true);
            setSpeechEnergy(0.75);
          },
          onPulse: (energy) => setSpeechEnergy(energy),
          onViseme: (v, energy) => {
            setViseme(v);
            setSpeechEnergy(energy);
          },
          onEnd: () => {
            setIsSpeaking(false);
            setSpeechEnergy(0);
            setViseme({ open: 0, wide: 0.35, round: 0 });
          },
          onUnavailable: () =>
            addToast('Speech unavailable', 'This browser does not support speechSynthesis.', 'warning'),
        });
      }

      const result = await sendChatMessage({
        config,
        history: messages,
        userText: text,
        memories,
        weather,
        conciseVoice: isCallActive || config.voiceEnabled,
        onChunk: ({ content, thinking, emotion: emo }) => {
          setEmotion(emo);
          if (content) setBubbleText(content.slice(0, 140));
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content, thinking, emotion: emo, isStreaming: true } : m
            )
          );

          if (speechSession && spokenCursor === 0 && content.length >= 16) {
            const match = content.match(/^([\s\S]*?[।?!.])(?:\s+|$)/);
            if (match && match[1].trim().length >= 10) {
              speechSession.enqueueSentence(match[1]);
              spokenCursor = match[0].length;
            }
          }
        },
      });

      const finalEmo = inferReplyEmotion(result.content, result.emotion);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: result.content,
                thinking: result.thinking,
                emotion: finalEmo,
                toolCall: result.toolCall,
                isStreaming: false,
              }
            : m
        )
      );
      setEmotion(finalEmo);
      setBubbleText(result.content.slice(0, 140));
      setIsSending(false);

      if (speechSession && result.content) {
        const remainder = result.content.slice(spokenCursor).trim();
        if (remainder) {
          speechSession.enqueueSentence(remainder);
        }
        speechSession.finish();
      }
    },
    [
      input,
      isSending,
      config,
      messages,
      memories,
      weather,
      isCallActive,
      notes,
      alarms,
      tasks,
      schedule,
      incomingCall,
      addToast,
      speakText,
      executeShutdownSession,
      handleAnswerIncomingCall,
      handleDeclineIncomingCall,
      requestPermission,
      handleLockDeviceAction,
    ]
  );

  const toggleMic = useCallback(() => {
    prewarmAudio();
    if (isListening && voiceHandleRef.current) {
      voiceHandleRef.current.stop();
      voiceHandleRef.current = null;
      setIsListening(false);
      return;
    }

    stopSpeaking();
    setIsSpeaking(false);
    setSpeechEnergy(0);
    setViseme({ open: 0, wide: 0.35, round: 0 });
    setIsListening(true);
    setEmotion('listening');

    voiceHandleRef.current = startVoiceListener({
      language: config.language,
      continuous: false,
      preferServerTranscribe: serverGeminiReady,
      onInterim: (text, emo) => {
        setEmotion(emo);
        if (text && text !== 'Listening...' && text !== 'শুনছি...' && text !== 'Transcribing...') {
          setInput(text);
        }
      },
      onFinal: (transcript) => {
        voiceHandleRef.current = null;
        setIsListening(false);
        if (transcript) {
          setInput(transcript);
          void handleSendMessage(transcript);
        }
      },
      onError: (msg) => {
        voiceHandleRef.current = null;
        setIsListening(false);
        addToast('Voice input', msg, 'warning');
      },
    });
  }, [isListening, config.language, serverGeminiReady, addToast, handleSendMessage]);

  const handleStartLiveCall = () => {
    prewarmAudio();
    stopSpeaking();
    setActivePage('dashboard');
    setShowThemePanel(false);
    setStageFullscreen(true);
    setIsCallActive(true);
    setDockMode('call');
    setEmotion('warm');
    const greeting =
      config.language === 'bn'
        ? 'হ্যালো কায়সিন! বলো, আমি শুনছি।'
        : "Hi Kaysin! I'm listening in English or বাংলা.";
    setBubbleText(greeting);
    if (!serverGeminiReady) {
      speakText(greeting);
    }
  };

  const handleEndCall = () => {
    stopSpeaking();
    setIsSpeaking(false);
    setIsCallActive(false);
    setStageFullscreen(false);
    setDockMode('chat');
    setEmotion('happy');
  };

  const handlePoke = () => {
    const next = POKE_LINES[pokeIdxRef.current % POKE_LINES.length];
    pokeIdxRef.current += 1;
    setEmotion(next.emotion);
    setBubbleText(next.text);
  };

  const handleQuickAction = (action: 'circle' | 'weather' | 'news' | 'android') => {
    if (action === 'circle') {
      setCircleSearchOpen(true);
    } else if (action === 'weather') {
      setActivePage('weather');
    } else if (action === 'news') {
      setActivePage('news');
    } else {
      setActivePage('desktop');
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => addToast('Copied to clipboard', undefined, 'success'),
      () => addToast('Copy failed', 'Please copy manually.', 'warning')
    );
  };

  const exportJson = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    addToast(`Exported ${filename}`, undefined, 'success');
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const wallpaperStyle: React.CSSProperties = useMemo(() => {
    if (config.wallpaper === 'custom' && config.customWallpaperUrl) {
      return {
        backgroundImage: `url(${config.customWallpaperUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    if (config.wallpaper === 'starry') {
      return {
        backgroundImage: 'url(/assets/wallpapers/starry_night_bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    if (config.wallpaper === 'alpine') {
      return {
        backgroundImage: 'url(/assets/wallpapers/alpine_peaks_bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    return {
      backgroundImage: 'url(/assets/wallpapers/sakura_window_bg.jpg)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }, [config.wallpaper, config.customWallpaperUrl]);

  const blurPx = Math.max(0, config.wallpaperBlur ?? 6);
  const emotionLabelMap: Record<EmotionTag, string> = {
    neutral: 'Calm',
    happy: 'Happy',
    warm: 'Warm',
    curious: 'Curious',
    thinking: 'Thinking',
    excited: 'Excited',
    calm: 'Calm',
    empathetic: 'Empathetic',
    listening: 'Listening',
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden text-white bg-[#10131e]">
      {/* 1. Replaceable blurred screen wallpaper layer */}
      <div
        className="fixed inset-0 z-0 pointer-events-none transition-all duration-300"
        style={{
          ...wallpaperStyle,
          filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
          transform: blurPx > 0 ? 'scale(1.06)' : undefined,
        }}
      />
      {/* Ultra-light balanced scrim so frosted glass panels glow cleanly over wallpaper */}
      <div className="fixed inset-0 z-[1] bg-gradient-to-br from-slate-950/10 via-transparent to-slate-950/24 pointer-events-none" />

      {/* 2. Full-Screen Living Animated Character Backdrop */}
      <CharacterStage
        character={character}
        emotion={emotion}
        isSpeaking={isSpeaking}
        speechEnergy={speechEnergy}
        viseme={viseme}
        onPoke={handlePoke}
        isFullscreen={effectiveFullscreen}
        isCallActive={isCallActive}
        dimmed={activePage !== 'dashboard'}
      />

      {/* Compact Corner Bar when Phone Horizontal auto-fullscreen is active */}
      {isPhoneLandscape && effectiveFullscreen && !isCallActive && (
        <div className="fixed top-2.5 right-3 z-[80] flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              setLandscapePanelsOverride(true);
              setStageFullscreen(false);
            }}
            className="h-8 px-3 rounded-full glass-panel-strong text-white/95 text-xs font-medium flex items-center gap-1.5 border border-white/25 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Show UI
          </button>
          <button
            type="button"
            onClick={() => void toggleNativeFullscreen()}
            title={isBrowserFullscreen ? 'Exit Browser Fullscreen' : 'Enter Browser Fullscreen'}
            aria-label={isBrowserFullscreen ? 'Exit Browser Fullscreen' : 'Enter Browser Fullscreen'}
            className="w-8 h-8 rounded-full glass-panel-strong text-white/95 flex items-center justify-center border border-white/25 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3. Main Floating Translucent Shell (responsive for Android Phone, Tablet, Android TV & Desktop) */}
      <div
        className={`relative z-10 h-full w-full flex flex-col gap-2.5 pointer-events-none ${
          isTvActive
            ? 'p-5 sm:p-7'
            : effectiveFullscreen
              ? 'p-2 sm:p-3'
              : 'p-2.5 sm:p-4 pb-16 md:pb-4'
        }`}
      >
        {/* Top Bar matching reference UI window chrome (auto-hidden during phone landscape fullscreen) */}
        {!(isPhoneLandscape && effectiveFullscreen) && (
        <div className="flex items-center justify-between gap-3 shrink-0 h-8 pointer-events-auto">
          <div className="flex items-center gap-2 pl-2">
            <span className="w-3 h-3 rounded-full bg-[#ff5f57] shadow-sm" />
            <span className="w-3 h-3 rounded-full bg-[#febc2e] shadow-sm" />
            <span className="w-3 h-3 rounded-full bg-[#28c840] shadow-sm" />
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Anime Character Switcher */}
            <div className="hidden md:flex items-center gap-1 glass-panel-strong rounded-full px-1.5 py-1">
              {characters.map((c) => {
                const active = c.id === character.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveCharacterId(c.id);
                      setEmotion('happy');
                      setBubbleText(`Hi! I'm ${c.name}. How can I help you today? ♡`);
                    }}
                    title={`Switch character to ${c.name}`}
                    aria-label={`Switch character to ${c.name}`}
                    className={`w-6 h-6 rounded-full overflow-hidden transition-all cursor-pointer border ${
                      active
                        ? 'border-white ring-2 ring-blue-400/80 scale-105'
                        : 'border-white/25 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={c.imageUrl}
                      alt={c.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setIsCallActive(false);
                  setStageFullscreen(false);
                  setActivePage('character');
                }}
                title="Character Studio (upload & calibrate)"
                aria-label="Open Character Studio"
                className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white/95 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setCircleSearchOpen(true)}
              className="h-8 px-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white/95 border border-white/25 flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
              title="Circle to Search (Analyze active screen)"
              aria-label="Open Circle to Search"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span className="hidden lg:inline whitespace-nowrap">Circle Search</span>
            </button>

            <button
              type="button"
              onClick={isCallActive ? handleEndCall : handleStartLiveCall}
              className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isCallActive
                  ? 'bg-emerald-500/85 text-white border border-emerald-200/40'
                  : 'bg-white/15 hover:bg-white/25 text-white/95 border border-white/25'
              }`}
              title="Live Video Call mode"
              aria-label="Toggle Live Video Call"
            >
              <Video className="w-3.5 h-3.5" />
              <span className="hidden lg:inline whitespace-nowrap">
                {isCallActive ? 'In Call' : 'Live Call'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFloatingMode((v) => !v)}
              className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                floatingMode
                  ? 'accent-bg text-white'
                  : 'bg-white/15 hover:bg-white/25 text-white/95 border border-white/25'
              }`}
              title="Floating Companion Window"
              aria-label="Toggle Floating Window"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline whitespace-nowrap">
                {floatingMode ? 'Floating On' : 'Floating'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsCallActive(false);
                setActivePage('dashboard');
                setWidgetManagerOpen(false);
                setShowThemePanel((v) => !v);
              }}
              className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                showThemePanel
                  ? 'accent-bg text-white'
                  : 'bg-white/15 hover:bg-white/25 text-white/95 border border-white/25'
              }`}
              title="Theme & Replaceable Wallpaper"
              aria-label="Toggle Theme & Wallpaper panel"
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden lg:inline whitespace-nowrap">Theme</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowThemePanel(false);
                setWidgetManagerOpen((v) => !v);
              }}
              className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                widgetManagerOpen
                  ? 'accent-bg text-white'
                  : 'bg-white/15 hover:bg-white/25 text-white/95 border border-white/25'
              }`}
              title="Remove / Return Widgets & UI Scale"
              aria-label="Manage Widgets & Resizable UI"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden lg:inline whitespace-nowrap">Widgets</span>
              {hiddenWidgets.length > 0 && (
                <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-sky-400 text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {hiddenWidgets.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsCallActive(false);
                setStageFullscreen(false);
                setActivePage('notifications');
              }}
              className="relative w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/90 transition-colors cursor-pointer"
              title="Notifications"
              aria-label="Open notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-[9.5px] font-semibold flex items-center justify-center text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsCallActive(false);
                setStageFullscreen(false);
                setActivePage('settings');
              }}
              className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/90 transition-colors cursor-pointer"
              title="Application Settings"
              aria-label="Open settings"
            >
              <Settings className="w-4 h-4" />
            </button>

            <span className="h-4 w-px bg-white/20 mx-0.5 hidden sm:inline-block" />

            {/* Desktop-style window controls (- □ ×) */}
            <div className="hidden sm:flex items-center gap-0.5 text-white/85">
              <button
                type="button"
                onClick={() => setFloatingMode((v) => !v)}
                className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                title="Floating Companion Mode"
                aria-label="Toggle floating mode"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isPhoneLandscape && !landscapePanelsOverride && activePage === 'dashboard') {
                    setLandscapePanelsOverride(true);
                    setStageFullscreen(false);
                  } else {
                    setStageFullscreen((v) => !v);
                  }
                }}
                className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                title={effectiveFullscreen ? 'Restore dashboard panels' : 'Full-screen character'}
                aria-label={effectiveFullscreen ? 'Restore dashboard panels' : 'Full-screen character'}
              >
                {effectiveFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Square className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isCallActive) handleEndCall();
                  else {
                    setStageFullscreen(false);
                    setActivePage('dashboard');
                  }
                }}
                className="w-7 h-7 rounded-lg hover:bg-rose-500/40 flex items-center justify-center cursor-pointer"
                title={isCallActive ? 'End Call' : 'Reset to Dashboard'}
                aria-label={isCallActive ? 'End Call' : 'Reset to Dashboard'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
        )}

        {/* 3-Column Pinned Resizable Layout */}
        <div className="flex-1 min-h-0 flex gap-1.5 overflow-hidden">
          {/* Left Navigation + Drag Resize Handle */}
          {!(effectiveFullscreen && activePage === 'dashboard') && (
            <>
              <div className="hidden md:flex h-full shrink-0 pointer-events-auto">
                <Sidebar
                  activePage={activePage}
                  width={layoutSizes.sidebarWidth}
                  onSelect={(page) => {
                    setIsCallActive(false);
                    setActivePage(page);
                    setStageFullscreen(false);
                    if (page !== 'dashboard') setShowThemePanel(false);
                  }}
                  onOpenFloating={() => setFloatingMode(true)}
                  isSpeaking={isSpeaking}
                />
              </div>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize sidebar panel"
                title="Drag to resize sidebar (double-click to reset)"
                onPointerDown={(e) => startResizeDrag('left', e.clientX)}
                onDoubleClick={() => setLayoutSizes((prev) => ({ ...prev, sidebarWidth: 228 }))}
                className="hidden md:flex w-2 shrink-0 cursor-col-resize items-center justify-center group pointer-events-auto"
              >
                <span className="w-1 h-12 rounded-full bg-white/15 group-hover:bg-sky-300/75 transition-colors" />
              </div>
            </>
          )}

          {/* Center Main Region */}
          <main
            className={`flex-1 min-w-0 h-full flex flex-col relative overflow-hidden ${
              activePage === 'dashboard' && !isCallActive
                ? 'pointer-events-none'
                : 'pointer-events-auto'
            }`}
          >
            {activePage === 'dashboard' && !isCallActive && (
              <>
                <div className="flex-1 min-h-0 flex relative pointer-events-none">
                  {/* Floating Speech Bubble with downward pointer tail (hidden in portrait & fullscreen, or if removed) */}
                  {!isPhonePortrait &&
                    !effectiveFullscreen &&
                    !hiddenWidgets.includes('speechBubble') && (
                  <div className="pointer-events-auto absolute top-1 right-1 sm:right-4 z-20 max-w-[270px]">
                    <div className="relative glass-panel-strong rounded-2xl px-4 py-3 text-white shadow-xl">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10.5px] font-medium text-white/80">
                          {character.name} · {emotionLabelMap[emotion]}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (isSpeaking) {
                                stopSpeaking();
                                setIsSpeaking(false);
                                setSpeechEnergy(0);
                                setViseme({ open: 0, wide: 0.35, round: 0 });
                              } else {
                                speakText(bubbleText);
                              }
                            }}
                            title={isSpeaking ? 'Stop speaking' : 'Speak aloud with lip-sync'}
                            className="text-white/75 hover:text-white transition-colors p-0.5 cursor-pointer"
                            aria-label={isSpeaking ? 'Stop speaking' : 'Speak aloud'}
                          >
                            {isSpeaking ? (
                              <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFloatingMode(true)}
                            title="Open floating desktop character"
                            className="text-white/75 hover:text-white transition-colors p-0.5 cursor-pointer"
                            aria-label="Open floating character mode"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => hideWidget('speechBubble')}
                            title="Remove Speech Bubble widget"
                            className="text-white/75 hover:text-rose-300 transition-colors p-0.5 cursor-pointer"
                            aria-label="Remove Speech Bubble widget"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[13.5px] leading-snug text-white/95 whitespace-pre-line line-clamp-3">
                        {bubbleText}
                      </p>
                      <div className="flex items-center gap-[2px] h-4 mt-2" aria-hidden="true">
                        {[25, 60, 42, 85, 50, 95, 70, 38, 66, 30, 52, 22, 40, 18, 28, 16, 20, 14].map(
                          (val, i) => (
                            <span
                              key={i}
                              className="w-[3px] rounded-full bg-gradient-to-t from-blue-400 to-sky-100"
                              style={{
                                height: `${Math.max(20, val)}%`,
                                animationName: isSpeaking ? 'ella-wave-bar' : 'none',
                                animationDuration: `${0.38 + (i % 4) * 0.11}s`,
                                animationTimingFunction: 'ease-in-out',
                                animationIterationCount: 'infinite',
                                animationDelay: `${i * 0.03}s`,
                                opacity: isSpeaking ? 1 : 0.72,
                              }}
                            />
                          )
                        )}
                      </div>
                      {/* Downward speech bubble pointer matching frosted glass */}
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-2 left-8 w-3.5 h-3.5 rotate-45 bg-white/15 backdrop-blur-md border-r border-b border-white/30"
                      />
                    </div>
                  </div>
                  )}

                  {/* Theme & Wallpaper Floating Panel positioned right below Speech Bubble (hidden in portrait) */}
                  {showThemePanel && !isPhonePortrait && !effectiveFullscreen && (
                    <div className="pointer-events-auto absolute top-[128px] right-1 sm:right-4 z-30">
                      <ThemePanel
                        config={config}
                        onChange={updateConfig}
                        onClose={() => setShowThemePanel(false)}
                        compact
                      />
                    </div>
                  )}
                </div>

                {!effectiveFullscreen && (
                  <div className="pointer-events-auto">
                    <ChatDock
                      mode={dockMode}
                      onModeChange={setDockMode}
                      input={input}
                      onInputChange={setInput}
                      onSubmit={() => {
                        handleSendMessage();
                        setActivePage('chat');
                      }}
                      isListening={isListening}
                      onToggleMic={toggleMic}
                      onStartLiveCall={handleStartLiveCall}
                      status={connectionStatus}
                      onStatusClick={() => setActivePage('api')}
                      onQuickAction={handleQuickAction}
                      onNavigate={setActivePage}
                      showQuickActions={!isPhonePortrait && !hiddenWidgets.includes('quickActions')}
                    />
                  </div>
                )}
              </>
            )}

            {activePage === 'chat' && (
              <ChatPage
                messages={messages}
                input={input}
                onInputChange={setInput}
                onSend={handleSendMessage}
                onClear={() =>
                  setConfirmModal({
                    title: 'Clear chat history?',
                    message: 'This will remove all current messages saved in this browser.',
                    confirmLabel: 'Clear chat',
                    danger: true,
                    onConfirm: () => {
                      setMessages([
                        {
                          id: `reset-${Date.now()}`,
                          role: 'assistant',
                          emotion: 'warm',
                          content: 'Chat cleared! Ready whenever you are.',
                          timestamp: nowTime(),
                        },
                      ]);
                      addToast('Chat cleared', undefined, 'info');
                    },
                  })
                }
                onSpeak={speakText}
                onCopy={copyText}
                isListening={isListening}
                onToggleMic={toggleMic}
                isSending={isSending}
                status={connectionStatus}
                modelName={config.model}
              />
            )}

            {activePage === 'news' && (
              <NewsPage
                news={news}
                selected={selectedNews}
                onSelect={setSelectedNews}
                onRefresh={() => {
                  setNews([...DEFAULT_NEWS]);
                  addToast('Headlines refreshed', 'Showing latest preview RSS snapshot.', 'success');
                }}
              />
            )}

            {activePage === 'weather' && (
              <WeatherPage
                weather={weather}
                onSelectCity={(city) => updateConfig({ city })}
                onRefresh={() => refreshWeather(config.city)}
                loading={weatherLoading}
              />
            )}

            {activePage === 'memory' && (
              <MemoryPage
                memories={memories}
                onAdd={(item) => {
                  const next: MemoryItem = {
                    ...item,
                    id: `m-${Date.now()}`,
                    createdAt: new Date().toISOString().slice(0, 10),
                  };
                  setMemories((prev) => [next, ...prev]);
                  addToast('Memory saved', item.key, 'success');
                }}
                onToggle={(id) =>
                  setMemories((prev) =>
                    prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
                  )
                }
                onDelete={(id) =>
                  setConfirmModal({
                    title: 'Forget this memory?',
                    message: 'Ella will no longer include this item in future conversations.',
                    confirmLabel: 'Delete',
                    danger: true,
                    onConfirm: () => {
                      setMemories((prev) => prev.filter((m) => m.id !== id));
                      addToast('Memory deleted', undefined, 'info');
                    },
                  })
                }
                onExport={() => exportJson('ella-memories.json', memories)}
              />
            )}

            {activePage === 'desktop' && (
              <DesktopAssistantPage
                config={config}
                notes={notes}
                alarms={alarms}
                tasks={tasks}
                schedule={schedule}
                incomingCall={incomingCall}
                onChangeConfig={updateConfig}
                onRequestPermission={requestPermission}
                onLaunchAndroidApp={(app: AndroidAppEntry) => {
                  const res = dispatchLaunchAndroidApp(app);
                  addToast(`Launched ${app.name}`, res.detail, 'success');
                  pushNotification(`App launch: ${app.name}`, res.detail, 'system');
                }}
                onSendCrossMessage={(params) => {
                  const res = dispatchCrossPlatformMessage(params);
                  addToast(`${params.platform} composer`, res.detail, 'success');
                  pushNotification(`Message via ${params.platform}`, `To ${params.recipient || 'contact'}`, 'assistant');
                }}
                onLockDevice={handleLockDeviceAction}
                onOpenCircleSearch={() => setCircleSearchOpen(true)}
                onEnterSleep={() => setIsSleeping(true)}
                onShutdownSession={() => {
                  const bye =
                    config.language === 'bn'
                      ? 'বিদায় কায়সিন! আমি সেশন বন্ধ করছি।'
                      : 'Goodbye Kaysin! Shutting down my active session now.';
                  speakText(bye);
                  window.setTimeout(() => executeShutdownSession(), 1800);
                }}
                onAddNote={(title, content) => {
                  setNotes((prev) => [
                    {
                      id: `note-${Date.now()}`,
                      title,
                      content,
                      category: 'Quick Note',
                      pinned: false,
                      createdAt: new Date().toISOString().slice(0, 10),
                    },
                    ...prev,
                  ]);
                  addToast('Note saved offline', title, 'success');
                }}
                onTogglePinNote={(id) =>
                  setNotes((prev) =>
                    prev
                      .map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n))
                      .sort((a, b) => Number(b.pinned) - Number(a.pinned))
                  )
                }
                onDeleteNote={(id) => setNotes((prev) => prev.filter((n) => n.id !== id))}
                onAddAlarm={(time24, label, repeat) => {
                  const next: AlarmItem = {
                    id: `al-${Date.now()}`,
                    time24,
                    label,
                    enabled: true,
                    repeat,
                  };
                  setAlarms((prev) => [next, ...prev]);
                  dispatchAndroidAlarm(time24, label);
                  addToast('Offline alarm set', `${time24} · ${label}`, 'success');
                }}
                onToggleAlarm={(id) =>
                  setAlarms((prev) =>
                    prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
                  )
                }
                onDeleteAlarm={(id) => setAlarms((prev) => prev.filter((a) => a.id !== id))}
                onTestRingAlarm={(alarm) => {
                  setRingingAlarm(alarm);
                  playOfflineRingtone('alarm');
                }}
                onAddTask={(title, dueTime) => {
                  setTasks((prev) => [
                    {
                      id: `tsk-${Date.now()}`,
                      title,
                      dueDate: new Date().toISOString().slice(0, 10),
                      dueTime,
                      completed: false,
                      priority: 'normal',
                    },
                    ...prev,
                  ]);
                  addToast('Task added', title, 'success');
                }}
                onToggleTask={(id) =>
                  setTasks((prev) =>
                    prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
                  )
                }
                onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
                onAddSchedule={(title, date, time) => {
                  setSchedule((prev) => [
                    { id: `sch-${Date.now()}`, title, date, time },
                    ...prev,
                  ]);
                  addToast('Added to schedule', `${time} · ${title}`, 'success');
                }}
                onDeleteSchedule={(id) =>
                  setSchedule((prev) => prev.filter((ev) => ev.id !== id))
                }
                onSimulateIncomingCall={(callerName, platform) => {
                  const callState: IncomingCallState = {
                    id: `call-${Date.now()}`,
                    callerName,
                    callerNumber: '+880 1XXX-XXXXXX',
                    platform,
                    status: 'ringing',
                  };
                  setIncomingCall(callState);
                  playOfflineRingtone('call');
                }}
                onSpeakText={speakText}
                onLaunchZorinApp={(name, cmd) => {
                  addToast(`Triggered ${name}`, `Zorin OS: ${cmd}`, 'info');
                  pushNotification(`App launch: ${name}`, `Command: ${cmd}`, 'system');
                }}
                onCopy={copyText}
              />
            )}

            {activePage === 'character' && (
              <CharacterStudioPage
                character={character}
                characters={characters}
                emotion={emotion}
                isSpeaking={isSpeaking}
                viseme={viseme}
                onSelectCharacter={(id) => setActiveCharacterId(id)}
                onAddCharacter={(next) => {
                  setCharacters((prev) => [...prev, next]);
                  setActiveCharacterId(next.id);
                }}
                onUpdateCharacter={(next) =>
                  setCharacters((prev) => prev.map((c) => (c.id === next.id ? next : c)))
                }
                onDeleteCharacter={(id) => {
                  setCharacters((prev) => prev.filter((c) => c.id !== id));
                  if (activeCharacterId === id) {
                    setActiveCharacterId(BUILTIN_CHARACTERS[0].id);
                  }
                  addToast('Character removed', undefined, 'info');
                }}
                onResetBuiltin={() => {
                  const builtinDefault = BUILTIN_CHARACTERS.find((b) => b.id === character.id);
                  if (builtinDefault) {
                    setCharacters((prev) =>
                      prev.map((c) => (c.id === builtinDefault.id ? builtinDefault : c))
                    );
                    addToast('Calibration reset', `Restored defaults for ${builtinDefault.name}.`, 'info');
                  } else {
                    const defaultCalib =
                      character.framing === 'scene'
                        ? {
                            leftEye: { x: 48, y: 35 },
                            rightEye: { x: 56, y: 37 },
                            mouth: { x: 52, y: 45 },
                            hand: { x: 57, y: 53 },
                          }
                        : {
                            leftEye: { x: 42, y: 38 },
                            rightEye: { x: 58, y: 38 },
                            mouth: { x: 50, y: 49 },
                            hand: { x: 60, y: 60 },
                          };
                    setCharacters((prev) =>
                      prev.map((c) =>
                        c.id === character.id ? { ...c, calibration: defaultCalib } : c
                      )
                    );
                    addToast('Calibration reset', `Reset anchor points for ${character.name}.`, 'info');
                  }
                }}
                onTestEmotion={(emo, speak) => {
                  setEmotion(emo);
                  const sample =
                    emo === 'happy'
                      ? `Yay! I'm ${character.name}, feeling happy and ready to help!`
                      : emo === 'warm'
                        ? 'হ্যালো কায়সিন! আমি এলা — বলো, কেমন আছো?'
                        : emo === 'empathetic'
                          ? 'আমি বুঝতে পারছি কায়সিন, একসাথে সমাধান করে ফেলি।'
                          : emo === 'curious'
                            ? 'Hmm, tell me more! What should we explore next?'
                            : emo === 'thinking'
                              ? 'Let me think carefully about that for a moment...'
                              : emo === 'excited'
                                ? 'Awesome! Let us get started right away!'
                                : emo === 'listening'
                                  ? 'I am listening closely — go ahead!'
                                  : 'Everything feels calm and steady.';
                  setBubbleText(sample);
                  if (speak) speakText(sample);
                }}
                onStopSpeaking={() => {
                  stopSpeaking();
                  setIsSpeaking(false);
                  setSpeechEnergy(0);
                  setViseme({ open: 0, wide: 0.35, round: 0 });
                }}
                onOpenFloat={() => setFloatingMode(true)}
                onToast={addToast}
              />
            )}

            {activePage === 'voice' && (
              <VoiceSettingsPage
                config={config}
                serverGeminiReady={serverGeminiReady}
                onChange={updateConfig}
                onSpeakSample={speakText}
                onToast={addToast}
              />
            )}

            {activePage === 'api' && (
              <ApiConfigPage
                config={config}
                serverGeminiReady={serverGeminiReady}
                onChange={updateConfig}
                onToast={addToast}
                onConnectionResult={(ok) => setConnError(!ok)}
              />
            )}

            {activePage === 'settings' && (
              <AppSettingsPage
                config={config}
                onChange={updateConfig}
                onExportConfig={() => exportJson('ella-config.json', config)}
                onRequestReset={() =>
                  setConfirmModal({
                    title: 'Reset all settings to defaults?',
                    message: 'Your theme, API preset, and voice preferences will return to defaults.',
                    confirmLabel: 'Reset defaults',
                    danger: true,
                    onConfirm: () => {
                      setConfig(DEFAULT_CONFIG);
                      setConnError(false);
                      addToast('Settings reset', undefined, 'info');
                    },
                  })
                }
              />
            )}

            {activePage === 'system' && <SystemInfoPage />}

            {activePage === 'notifications' && (
              <NotificationsPage
                notifications={notifications}
                onMarkAllRead={() =>
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                }
                onClearAll={() => setNotifications([])}
              />
            )}
          </main>

          {/* Right Pinned Widgets + Drag Resize Handle (hidden on portrait or fullscreen) */}
          {!isPhonePortrait &&
            !(effectiveFullscreen && activePage === 'dashboard') &&
            !isCallActive &&
            hasAnyRightWidget && (
              <>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize widgets panel"
                  title="Drag to resize widgets column (double-click to reset)"
                  onPointerDown={(e) => startResizeDrag('right', e.clientX)}
                  onDoubleClick={() => setLayoutSizes((prev) => ({ ...prev, widgetsWidth: 336 }))}
                  className="hidden lg:flex w-2 shrink-0 cursor-col-resize items-center justify-center group pointer-events-auto"
                >
                  <span className="w-1 h-12 rounded-full bg-white/15 group-hover:bg-sky-300/75 transition-colors" />
                </div>
                <div className="hidden lg:flex h-full shrink-0 pointer-events-auto">
                  <RightWidgets
                    weather={weather}
                    news={news}
                    notifications={notifications}
                    hiddenWidgets={hiddenWidgets}
                    width={layoutSizes.widgetsWidth}
                    onHideWidget={hideWidget}
                    onRestoreWidget={restoreWidget}
                    onNavigate={(page) => {
                      setIsCallActive(false);
                      setActivePage(page);
                    }}
                    onSelectNews={(item) => {
                      setIsCallActive(false);
                      setSelectedNews(item);
                      setActivePage('news');
                    }}
                  />
                </div>
              </>
            )}
        </div>
      </div>

      <WidgetLayoutManager
        open={widgetManagerOpen}
        hiddenWidgets={hiddenWidgets}
        uiScale={layoutSizes.uiScale}
        isPortraitHidden={isPhonePortrait}
        onToggleWidget={toggleWidget}
        onRestoreAll={() => {
          setHiddenWidgets([]);
          addToast('All widgets returned', undefined, 'success');
        }}
        onChangeScale={(uiScale) => setLayoutSizes((prev) => ({ ...prev, uiScale }))}
        onResetLayout={() => {
          setLayoutSizes({ sidebarWidth: 228, widgetsWidth: 336, uiScale: 1.0 });
          addToast('Panel sizes reset', undefined, 'info');
        }}
        onClose={() => setWidgetManagerOpen(false)}
      />

      {/* Live Video Call HUD Overlay */}
      {isCallActive && (
        <LiveCallHud
          character={character}
          emotion={emotion}
          isSpeaking={isSpeaking}
          isSending={isSending}
          language={config.language}
          voiceName={config.neuralVoice || 'Leda'}
          voicePitch={config.voicePitch || 1.14}
          preferServerTranscribe={serverGeminiReady}
          onLanguageChange={(lang) => updateConfig({ language: lang })}
          onUserEmotionDetected={setEmotion}
          onLiveSpeakingChange={(speaking) => {
            setIsSpeaking(speaking);
            if (!speaking) {
              setSpeechEnergy(0);
              setViseme({ open: 0, wide: 0.35, round: 0 });
            }
          }}
          onLiveViseme={(v, energy) => {
            setViseme(v);
            setSpeechEnergy(energy);
          }}
          onLiveReplyUpdate={(reply, emo) => {
            setEmotion(emo);
            setBubbleText(reply.slice(0, 140));
          }}
          onLiveTurnRecord={(userText, assistantText, emo) => {
            if (
              /\b(goodbye ella|shutdown ella|shut down ella)\b/i.test(userText) ||
              /বিদায়\s*এলা|শাটডাউন\s*এলা/.test(userText)
            ) {
              executeShutdownSession();
              return;
            }
            setMessages((prev) => [
              ...prev,
              { id: `u-${Date.now()}`, role: 'user', content: userText, timestamp: nowTime() },
              {
                id: `a-${Date.now() + 1}`,
                role: 'assistant',
                content: assistantText,
                emotion: emo,
                timestamp: nowTime(),
              },
            ]);
          }}
          onSubmitTurn={handleSendMessage}
          onStopSpeaking={() => {
            stopSpeaking();
            setIsSpeaking(false);
            setSpeechEnergy(0);
            setViseme({ open: 0, wide: 0.35, round: 0 });
          }}
          onEndCall={handleEndCall}
          lastReply={bubbleText}
        />
      )}

      {/* Floating Character Companion Overlay */}
      {floatingMode && (
        <FloatingPet
          character={character}
          emotion={emotion}
          bubbleText={bubbleText}
          isSpeaking={isSpeaking}
          speechEnergy={speechEnergy}
          viseme={viseme}
          isListening={isListening}
          isSending={isSending}
          onSend={(text) => handleSendMessage(text)}
          onToggleMic={toggleMic}
          onSpeak={() => speakText(bubbleText)}
          onStopSpeaking={() => {
            stopSpeaking();
            setIsSpeaking(false);
            setSpeechEnergy(0);
            setViseme({ open: 0, wide: 0.35, round: 0 });
          }}
          onPoke={handlePoke}
          onExpand={() => {
            setFloatingMode(false);
            setActivePage('dashboard');
          }}
          onClose={() => setFloatingMode(false)}
        />
      )}

      {/* Android Mobile Bottom Navigation Bar */}
      {!isCallActive && !effectiveFullscreen && (
        <nav
          className="md:hidden fixed bottom-2 left-2.5 right-2.5 z-40 glass-panel-strong rounded-2xl px-2 py-1.5 flex items-center justify-around border border-white/25 pointer-events-auto"
          aria-label="Mobile navigation"
        >
          {(
            [
              { id: 'dashboard', label: 'Home', icon: Home },
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'desktop', label: 'Android', icon: Smartphone },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActivePage(id);
                  setShowThemePanel(false);
                }}
                className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl min-w-[58px] min-h-[42px] cursor-pointer ${
                  active ? 'accent-bg text-white' : 'text-white/80'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-medium mt-0.5">{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCircleSearchOpen(true)}
            className="flex flex-col items-center justify-center px-3 py-1.5 rounded-xl min-w-[58px] min-h-[42px] text-sky-200 cursor-pointer"
          >
            <ScanSearch className="w-4 h-4" />
            <span className="text-[10px] font-medium mt-0.5">Circle</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="flex flex-col items-center justify-center px-3 py-1.5 rounded-xl min-w-[58px] min-h-[42px] text-white/80 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            <span className="text-[10px] font-medium mt-0.5">Menu</span>
          </button>
        </nav>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-[105] bg-black/60 backdrop-blur-sm flex">
          <div className="h-full p-3 flex flex-col bg-[#0d111d]/95 border-r border-white/20">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <Sidebar
              activePage={activePage}
              onSelect={(page) => {
                setIsCallActive(false);
                setActivePage(page);
                setMobileDrawerOpen(false);
              }}
              onOpenFloating={() => {
                setMobileDrawerOpen(false);
                setFloatingMode(true);
              }}
              isSpeaking={isSpeaking}
            />
          </div>
          <div className="flex-1" onClick={() => setMobileDrawerOpen(false)} />
        </div>
      )}

      <CircleToSearchModal
        open={circleSearchOpen}
        language={config.language}
        onClose={() => setCircleSearchOpen(false)}
        onSaveNote={(title, content, snapshotDataUrl) => {
          setNotes((prev) => [
            {
              id: `clip-${Date.now()}`,
              title,
              content,
              category: 'Screen Clip',
              pinned: false,
              createdAt: new Date().toISOString().slice(0, 10),
              snapshotDataUrl,
            },
            ...prev,
          ]);
          addToast('Saved screen summary to Notes', title, 'success');
        }}
        onAskElla={(promptText) => {
          setActivePage('chat');
          void handleSendMessage(promptText);
        }}
        onCopy={copyText}
      />

      <PermissionAuthModal
        request={permissionRequest}
        configuredPin={config.securityPin || '1234'}
        onClose={() => setPermissionRequest(null)}
      />

      <IncomingCallOverlay
        call={incomingCall}
        onAnswer={handleAnswerIncomingCall}
        onDecline={handleDeclineIncomingCall}
        onEnd={() => setIncomingCall(null)}
      />

      <AlarmRingingOverlay
        alarm={ringingAlarm}
        onDismiss={() => {
          stopOfflineRingtone();
          setRingingAlarm(null);
        }}
        onSnooze={() => {
          stopOfflineRingtone();
          if (ringingAlarm) {
            const snoozeTarget = new Date(Date.now() + 5 * 60_000);
            const t24 = `${String(snoozeTarget.getHours()).padStart(2, '0')}:${String(snoozeTarget.getMinutes()).padStart(2, '0')}`;
            setAlarms((prev) => [
              {
                id: `snz-${Date.now()}`,
                time24: t24,
                label: `${ringingAlarm.label} (Snoozed)`,
                enabled: true,
                repeat: 'Once',
              },
              ...prev,
            ]);
            addToast('Snoozed 5 minutes', `Ringing again at ${t24}`, 'info');
          }
          setRingingAlarm(null);
        }}
      />

      <SleepModeOverlay
        sleeping={isSleeping}
        onWake={() => {
          lastActivityRef.current = Date.now();
          setIsSleeping(false);
        }}
      />

      <SessionShutdownOverlay
        terminated={isSessionShutdown}
        onRestart={() => {
          lastActivityRef.current = Date.now();
          setIsSessionShutdown(false);
          setEmotion('happy');
          setBubbleText("I'm back! How can I help you today? ♡");
        }}
      />

      <DeviceLockedOverlay
        locked={isDeviceLocked}
        configuredPin={config.securityPin || '1234'}
        onUnlock={() => setIsDeviceLocked(false)}
      />

      <OfflineIndicator />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
      <ConfirmModal modal={confirmModal} onClose={() => setConfirmModal(null)} />
    </div>
  );
}
