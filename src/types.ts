export type NavPage =
  | 'dashboard'
  | 'chat'
  | 'news'
  | 'weather'
  | 'memory'
  | 'desktop'
  | 'character'
  | 'voice'
  | 'api'
  | 'settings'
  | 'system'
  | 'notifications';

export type WidgetId =
  | 'clock'
  | 'weather'
  | 'news'
  | 'system'
  | 'notifications'
  | 'speechBubble'
  | 'quickActions';

export type ProviderType = 'cloud' | 'local' | 'openai' | 'gemini';

export type EmotionTag =
  | 'neutral'
  | 'happy'
  | 'warm'
  | 'curious'
  | 'thinking'
  | 'excited'
  | 'calm'
  | 'empathetic'
  | 'listening';

export interface VisemeState {
  open: number;
  wide: number;
  round: number;
}

export type ConnectionStatus = 'online' | 'no-key' | 'error';

export type ThemePresetId = 'graphite' | 'cobalt' | 'violet' | 'magenta' | 'emerald';

export type WallpaperId = 'sakura' | 'starry' | 'alpine' | 'custom';

export type DockMode = 'chat' | 'voice' | 'assistant' | 'call';

export interface EllaConfig {
  provider: ProviderType;
  baseURL: string;
  apiKey: string;
  model: string;
  sttBaseURL: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  language: 'auto' | 'en' | 'bn';
  voiceName: string;
  banglaVoiceName: string;
  neuralVoice?: 'Leda' | 'Laomedeia' | 'Autonoe' | 'Despina' | 'Zephyr' | 'Aoede' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';
  voiceRate: number;
  banglaVoiceRate: number;
  voicePitch: number;
  voiceEnabled: boolean;
  keepInTray: boolean;
  disableGpu: boolean;
  transparency: boolean;
  themePreset: ThemePresetId;
  accentColor: string;
  wallpaper: WallpaperId;
  customWallpaperUrl: string;
  wallpaperBlur: number;
  city: string;
  wakeWordEnabled: boolean;
  rssFeeds: string[];
  idleSleepMinutes?: number;
  tvMode?: 'auto' | 'on' | 'off';
  securityPin?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: 'Quick Note' | 'Idea' | 'Screen Clip' | 'Personal';
  pinned: boolean;
  createdAt: string;
  snapshotDataUrl?: string;
}

export interface AlarmItem {
  id: string;
  time24: string; // HH:MM
  label: string;
  enabled: boolean;
  repeat: 'Once' | 'Daily' | 'Weekdays';
}

export interface TaskItem {
  id: string;
  title: string;
  dueDate: string;
  dueTime?: string;
  completed: boolean;
  priority: 'normal' | 'high';
}

export interface ScheduleEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  note?: string;
}

export interface IncomingCallState {
  id: string;
  callerName: string;
  callerNumber: string;
  platform: 'Phone' | 'WhatsApp' | 'Telegram';
  status: 'ringing' | 'answered' | 'declined' | 'ended';
  startedAt?: number;
}

export interface AndroidAppEntry {
  id: string;
  name: string;
  packageName: string;
  intentUri: string;
  webFallback: string;
  tvSupported: boolean;
  category: 'Communication' | 'Media' | 'System' | 'Utility';
}

export interface PermissionActionRequest {
  id: string;
  kind: 'launch-app' | 'send-message' | 'lock-device' | 'system-command' | 'answer-call' | 'circle-search';
  title: string;
  description: string;
  targetLabel: string;
  requiresAuth: boolean;
  details?: { label: string; value: string }[];
  onApprove: () => void | Promise<void>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  emotion?: EmotionTag;
  timestamp: string;
  toolCall?: {
    name: string;
    result: string;
  };
  isStreaming?: boolean;
}

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  category: 'World' | 'Tech' | 'Climate' | 'Bangladesh';
  publishedAt: string;
  summary: string;
  url: string;
  imageUrl: string;
  gradient: string;
  readTime: string;
}

export interface WeatherData {
  city: string;
  country: string;
  temp: number;
  condition: string;
  high: number;
  low: number;
  humidity: number;
  windKmh: number;
  feelsLike: number;
  hourly: { time: string; temp: number; condition: string }[];
  daily: { day: string; high: number; low: number; condition: string }[];
  source: 'live' | 'fallback';
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  key: string;
  value: string;
  category: 'Preference' | 'System' | 'Personal' | 'Project';
  enabled: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  category: 'news' | 'weather' | 'system' | 'assistant';
  read: boolean;
}

export interface Point {
  x: number; // 0..100 percentage
  y: number; // 0..100 percentage
}

export interface CharacterCalibration {
  leftEye: Point;
  rightEye: Point;
  mouth: Point;
  hand?: Point;
  eyeScale?: number;
  mouthScale?: number;
}

export interface CharacterProfile {
  id: string;
  name: string;
  imageUrl: string;
  type: 'image' | 'live2d';
  framing?: 'cutout' | 'scene' | 'portrait';
  isCutout?: boolean;
  calibration: CharacterCalibration;
  isBuiltin?: boolean;
  live2dMeta?: {
    modelName: string;
    expressions: number;
    motions: number;
    physics: boolean;
  };
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface ConfirmModalState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface DiagnosticFinding {
  runtime: 'ollama' | 'lmstudio' | 'llamacpp' | 'gguf-only' | 'error' | 'unknown';
  headline: string;
  summary: string;
  suggestedBaseURL?: string;
  suggestedModel?: string;
  commands: { label: string; command: string; note?: string }[];
  nextStep: string;
}
