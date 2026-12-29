import type {
  CharacterProfile,
  EllaConfig,
  MemoryItem,
  NewsItem,
  NotificationItem,
  ProviderType,
  ThemePresetId,
  WeatherData,
} from '../types';

export const PROVIDER_PRESETS: Record<
  ProviderType,
  {
    label: string;
    baseURL: string;
    defaultModel: string;
    requiresKey: boolean;
    timeoutMs: number;
    hint: string;
  }
> = {
  cloud: {
    label: 'Ella Fast Cloud (Dhaka Bangla + English)',
    baseURL: '/api',
    defaultModel: 'gemini-4-hydrogen',
    requiresKey: false,
    timeoutMs: 30_000,
    hint: 'Instant server-side streaming + natural Dhaka Bangla neural voice & bilingual speech recognition. Works immediately with zero local setup.',
  },
  local: {
    label: 'Local server (Ollama / LM Studio / llama.cpp)',
    baseURL: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    requiresKey: false,
    timeoutMs: 600_000,
    hint: 'No API key required — Ella sends a placeholder key automatically. Supports 10-minute timeout for large local models.',
  },
  gemini: {
    label: 'Google Gemini (OpenAI-compatible)',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    defaultModel: 'gemini-2.5-flash',
    requiresKey: true,
    timeoutMs: 45_000,
    hint: 'Paste a key starting with AIza to auto-switch to Gemini. Model names change often — use Load available models.',
  },
  openai: {
    label: 'OpenAI-compatible endpoint',
    baseURL: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
    timeoutMs: 45_000,
    hint: 'Works with OpenAI, OpenRouter, DeepSeek, Groq, or any OpenAI-style /v1 server.',
  },
};

export const THEME_PRESETS: Record<
  ThemePresetId,
  { label: string; bg: string; bgStrong: string; border: string; swatch: string }
> = {
  graphite: {
    label: 'Graphite',
    bg: 'rgba(255, 255, 255, 0.12)',
    bgStrong: 'rgba(24, 28, 44, 0.30)',
    border: 'rgba(255, 255, 255, 0.30)',
    swatch: '#4b5563',
  },
  cobalt: {
    label: 'Cobalt',
    bg: 'rgba(37, 99, 235, 0.18)',
    bgStrong: 'rgba(22, 42, 92, 0.34)',
    border: 'rgba(147, 197, 253, 0.34)',
    swatch: '#2563eb',
  },
  violet: {
    label: 'Violet',
    bg: 'rgba(124, 58, 237, 0.18)',
    bgStrong: 'rgba(48, 28, 88, 0.34)',
    border: 'rgba(196, 181, 253, 0.34)',
    swatch: '#7c3aed',
  },
  magenta: {
    label: 'Rose',
    bg: 'rgba(192, 38, 211, 0.16)',
    bgStrong: 'rgba(64, 22, 60, 0.34)',
    border: 'rgba(244, 114, 182, 0.34)',
    swatch: '#c026d3',
  },
  emerald: {
    label: 'Emerald',
    bg: 'rgba(16, 185, 129, 0.16)',
    bgStrong: 'rgba(16, 48, 42, 0.34)',
    border: 'rgba(110, 231, 183, 0.32)',
    swatch: '#10b981',
  },
};

export const ACCENT_COLORS = [
  { label: 'Blue', hex: '#3b82f6', rgb: '59, 130, 246' },
  { label: 'Violet', hex: '#8b5cf6', rgb: '139, 92, 246' },
  { label: 'Pink', hex: '#ec4899', rgb: '236, 72, 153' },
  { label: 'Emerald', hex: '#10b981', rgb: '16, 185, 129' },
  { label: 'Amber', hex: '#f59e0b', rgb: '245, 158, 11' },
  { label: 'Espresso', hex: '#785a46', rgb: '120, 90, 70' },
];

export const DEFAULT_CONFIG: EllaConfig = {
  provider: 'cloud',
  baseURL: '/api',
  apiKey: '',
  model: 'gemini-4-hydrogen',
  sttBaseURL: '',
  temperature: 0.7,
  maxTokens: 1024,
  timeoutMs: 30_000,
  language: 'auto',
  voiceName: '',
  banglaVoiceName: '',
  neuralVoice: 'Leda',
  voiceRate: 0.95,
  banglaVoiceRate: 0.92,
  voicePitch: 1.14,
  voiceEnabled: true,
  keepInTray: false,
  disableGpu: false,
  transparency: true,
  themePreset: 'graphite',
  accentColor: '#3b82f6',
  wallpaper: 'sakura',
  customWallpaperUrl: '',
  wallpaperBlur: 6,
  city: 'Dhaka',
  wakeWordEnabled: false,
  idleSleepMinutes: 5,
  tvMode: 'auto',
  securityPin: '1234',
  rssFeeds: [
    'https://feeds.bbci.co.uk/news/world/rss.xml',
    'https://www.reutersagency.com/feed/?taxonomy=best-topics&post_type=best',
    'https://www.thedailystar.net/frontpage/rss.xml',
  ],
};

export const BUILTIN_ELLA: CharacterProfile = {
  id: 'builtin-ella-final',
  name: 'Ella',
  imageUrl: '/assets/aistudio/caracter_final__c412d1bf.png',
  type: 'image',
  framing: 'cutout',
  isCutout: true,
  isBuiltin: true,
  calibration: {
    leftEye: { x: 42.5, y: 36.8 },
    rightEye: { x: 62.6, y: 36.8 },
    mouth: { x: 52.3, y: 47.4 },
    hand: { x: 24.0, y: 78.0 },
  },
};

export const BUILTIN_CHARACTERS: CharacterProfile[] = [
  BUILTIN_ELLA,
  {
    id: 'builtin-ella-sakura',
    name: 'Ella Sakura',
    imageUrl: '/assets/aistudio/Ella_Caracter_efb047c7.png',
    type: 'image',
    framing: 'scene',
    isBuiltin: true,
    calibration: {
      leftEye: { x: 46.4, y: 30.2 },
      rightEye: { x: 54.1, y: 34.8 },
      mouth: { x: 49.0, y: 40.6 },
      hand: { x: 56.0, y: 48.0 },
    },
  },
  {
    id: 'builtin-ella-blossom',
    name: 'Ella Blossom',
    imageUrl: '/assets/aistudio/Ella_caracter_2_e54a9e0d.png',
    type: 'image',
    framing: 'portrait',
    isBuiltin: true,
    calibration: {
      leftEye: { x: 51.0, y: 28.0 },
      rightEye: { x: 65.2, y: 32.5 },
      mouth: { x: 56.5, y: 37.8 },
      hand: { x: 66.0, y: 43.0 },
    },
  },
  {
    id: 'builtin-aria',
    name: 'Aria',
    imageUrl: '/assets/images/char_aria_sakura_1797228406465.jpg',
    type: 'image',
    framing: 'portrait',
    isBuiltin: true,
    calibration: {
      leftEye: { x: 42.8, y: 28.4 },
      rightEye: { x: 57.6, y: 28.4 },
      mouth: { x: 50.4, y: 36.8 },
      hand: { x: 18.0, y: 48.0 },
    },
  },
  {
    id: 'builtin-sora',
    name: 'Sora',
    imageUrl: '/assets/images/char_sora_sky_1797228409184.jpg',
    type: 'image',
    framing: 'portrait',
    isBuiltin: true,
    calibration: {
      leftEye: { x: 41.4, y: 33.8 },
      rightEye: { x: 59.0, y: 33.8 },
      mouth: { x: 50.2, y: 42.4 },
      hand: { x: 57.0, y: 60.0 },
    },
  },
  {
    id: 'builtin-hana',
    name: 'Hana',
    imageUrl: '/assets/images/char_hana_midnight_1797228407358.jpg',
    type: 'image',
    framing: 'portrait',
    isBuiltin: true,
    calibration: {
      leftEye: { x: 45.2, y: 29.8 },
      rightEye: { x: 60.8, y: 31.2 },
      mouth: { x: 51.8, y: 39.2 },
      hand: { x: 65.0, y: 53.0 },
    },
  },
];

export const DEFAULT_MEMORIES: MemoryItem[] = [
  {
    id: 'm1',
    key: 'User Name & City',
    value: 'Kaysin, based in Dhaka, Bangladesh (BST, UTC+6).',
    category: 'Personal',
    enabled: true,
    createdAt: '2025-04-29',
  },
  {
    id: 'm2',
    key: 'Languages',
    value: 'Communicate naturally in both English and Bangla (বাংলা). Match the language Kaysin writes in.',
    category: 'Preference',
    enabled: true,
    createdAt: '2025-04-29',
  },
  {
    id: 'm3',
    key: 'Operating System',
    value: 'Zorin OS (Ubuntu/GNOME). Prefer copy-paste terminal commands and honest technical notes.',
    category: 'System',
    enabled: true,
    createdAt: '2025-04-29',
  },
  {
    id: 'm4',
    key: 'Active Model Goal',
    value: 'Connect local Qwen model (Ollama / LM Studio / llama.cpp or .gguf) and plan faster-whisper local STT.',
    category: 'Project',
    enabled: true,
    createdAt: '2025-04-29',
  },
];

export const DEFAULT_NEWS: NewsItem[] = [
  {
    id: 'n1',
    title: 'AI revolution accelerates across the world',
    source: 'Reuters',
    category: 'Tech',
    publishedAt: '2h ago',
    readTime: '4 min read',
    summary:
      'Open-weight models and local inference servers continue lowering hardware barriers, letting desktop users run multilingual assistants privately on consumer GPUs and CPUs.',
    url: 'https://www.reuters.com/technology/',
    imageUrl: '/assets/images/news_ai_revolution_1797227804901.jpg',
    gradient: 'from-blue-600/80 via-sky-700/70 to-indigo-900/90',
  },
  {
    id: 'n2',
    title: 'New climate action plan unveiled by UN',
    source: 'BBC',
    category: 'Climate',
    publishedAt: '3h ago',
    readTime: '5 min read',
    summary:
      'Delegates emphasized coastal resilience funding across South Asia, including expanded solar microgrids and early-warning flood monitoring networks.',
    url: 'https://www.bbc.com/news/science_and_environment',
    imageUrl: '/assets/images/news_climate_solar_1797227804596.jpg',
    gradient: 'from-cyan-600/75 via-teal-700/70 to-slate-900/90',
  },
  {
    id: 'n3',
    title: 'Tech giants bet big on next-gen AI chips',
    source: 'Forbes',
    category: 'Tech',
    publishedAt: '4h ago',
    readTime: '3 min read',
    summary:
      'Memory bandwidth and quantized FP8/INT4 execution remain the decisive bottlenecks for both cloud clusters and compact Linux workstations.',
    url: 'https://www.forbes.com/innovation/',
    imageUrl: '/assets/images/news_ai_chips_1797227806093.jpg',
    gradient: 'from-indigo-600/80 via-purple-800/75 to-slate-950/90',
  },
  {
    id: 'n4',
    title: 'Dhaka metro expansion hits new daily ridership milestone',
    source: 'The Daily Star',
    category: 'Bangladesh',
    publishedAt: '5h ago',
    readTime: '3 min read',
    summary:
      'Commuters across Uttara, Mirpur, and Motijheel continue shifting to electric rail as station feeder buses expand peak-hour capacity.',
    url: 'https://www.thedailystar.net/',
    imageUrl: '/assets/images/news_dhaka_metro_1797227804934.jpg',
    gradient: 'from-emerald-600/75 via-teal-800/70 to-slate-950/90',
  },
  {
    id: 'n5',
    title: 'GNOME & Ubuntu desktop ecosystems add faster Wayland support',
    source: 'OMG! Ubuntu',
    category: 'World',
    publishedAt: '7h ago',
    readTime: '4 min read',
    summary:
      'Improved fractional scaling and GPU acceleration updates benefit Zorin OS and Ubuntu users running translucent desktop shells.',
    url: 'https://www.omgubuntu.co.uk/',
    imageUrl: '/assets/images/news_linux_desktop_1797227806546.jpg',
    gradient: 'from-amber-600/75 via-orange-800/70 to-slate-950/90',
  },
];

export const DEFAULT_WEATHER: WeatherData = {
  city: 'Dhaka',
  country: 'BD',
  temp: 24,
  condition: 'Partly Cloudy',
  high: 28,
  low: 20,
  humidity: 72,
  windKmh: 12,
  feelsLike: 25,
  hourly: [
    { time: '15:00', temp: 25, condition: 'Partly Cloudy' },
    { time: '18:00', temp: 23, condition: 'Clear' },
    { time: '21:00', temp: 21, condition: 'Clear' },
    { time: '00:00', temp: 20, condition: 'Haze' },
    { time: '06:00', temp: 21, condition: 'Mist' },
    { time: '09:00', temp: 24, condition: 'Sunny' },
    { time: '12:00', temp: 27, condition: 'Partly Cloudy' },
  ],
  daily: [
    { day: 'Today', high: 28, low: 20, condition: 'Partly Cloudy' },
    { day: 'Wed', high: 29, low: 21, condition: 'Sunny' },
    { day: 'Thu', high: 30, low: 22, condition: 'Partly Cloudy' },
    { day: 'Fri', high: 28, low: 21, condition: 'Rain Showers' },
    { day: 'Sat', high: 27, low: 20, condition: 'Cloudy' },
    { day: 'Sun', high: 29, low: 21, condition: 'Sunny' },
    { day: 'Mon', high: 30, low: 22, condition: 'Partly Cloudy' },
  ],
  source: 'fallback',
  updatedAt: 'Default snapshot',
};

export const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'New news available',
    detail: '5 headlines loaded across World, Tech, Climate, and Bangladesh.',
    timeLabel: '2m ago',
    category: 'news',
    read: false,
  },
  {
    id: 'notif-2',
    title: 'Weather update: 24°C in Dhaka',
    detail: 'Partly cloudy with 72% humidity and 12 km/h wind.',
    timeLabel: '5m ago',
    category: 'weather',
    read: false,
  },
  {
    id: 'notif-3',
    title: 'Local Qwen setup helper ready',
    detail: 'Open API Configuration to paste your Zorin OS detection output.',
    timeLabel: '12m ago',
    category: 'assistant',
    read: true,
  },
];

export const ZORIN_QWEN_DETECT_CMD = `echo "=== OLLAMA ==="
which ollama && ollama list || echo "ollama not installed"
echo "=== LOCAL PORTS (/v1/models) ==="
for p in 11434 1234 8080 8000 5000; do
  echo "--- Port $p ---"
  curl -sS --max-time 2 http://127.0.0.1:$p/v1/models || echo "no response"
  echo ""
done
echo "=== GGUF FILES ==="
find ~ -maxdepth 4 -iname "*qwen*.gguf" -o -iname "*.gguf" 2>/dev/null | head -n 20`;

export const ZORIN_ALLOWED_APPS = [
  { name: 'Browser', command: 'xdg-open https://www.google.com', desc: 'Open default web browser on Zorin OS' },
  { name: 'Terminal', command: 'gnome-terminal', desc: 'Launch GNOME Terminal' },
  { name: 'Files', command: 'nautilus ~', desc: 'Open Home directory in Files' },
  { name: 'System Monitor', command: 'gnome-system-monitor', desc: 'Inspect CPU, RAM, and processes' },
  { name: 'Text Editor', command: 'gnome-text-editor', desc: 'Open GNOME Text Editor' },
  { name: 'Settings', command: 'gnome-control-center', desc: 'Open Zorin OS System Settings' },
];
