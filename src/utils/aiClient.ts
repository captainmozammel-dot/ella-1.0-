import type { ChatMessage, EllaConfig, EmotionTag, MemoryItem, WeatherData } from '../types';
import { OFFLINE_ONLY } from '../config/appMode';
import { inferReplyEmotion } from './emotionAndLipSync';
import {
  containsBangla,
  extractEmotionTag,
  extractThinkBlocks,
  sanitizeApiKey,
  sanitizeBaseUrl,
} from './sanitize';

let cachedGeminiReady: boolean | null = null;
let localOfflineUntil = 0;

export async function checkServerHealth(force = false): Promise<boolean> {
  // Phone build: there is no server or cloud API, everything is on-device.
  if (OFFLINE_ONLY) {
    cachedGeminiReady = false;
    return false;
  }
  if (!force && cachedGeminiReady !== null) return cachedGeminiReady;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1500);
    const res = await fetch('/api/health', { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) {
      cachedGeminiReady = false;
      return false;
    }
    const data = (await res.json()) as { geminiReady?: boolean };
    cachedGeminiReady = Boolean(data.geminiReady);
    return cachedGeminiReady;
  } catch {
    cachedGeminiReady = false;
    return false;
  }
}

export function resetLocalProbeCache(): void {
  localOfflineUntil = 0;
}

function buildAuthHeaders(config: EllaConfig): Record<string, string> {
  const key = sanitizeApiKey(config.apiKey);
  const effectiveKey = config.provider === 'local' ? key || 'ollama' : key;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (effectiveKey) {
    headers.Authorization = `Bearer ${effectiveKey}`;
  }
  return headers;
}

function normalizeModelsUrl(baseURL: string): string {
  const cleaned = sanitizeBaseUrl(baseURL).replace(/\/+$/, '');
  return `${cleaned}/models`;
}

function normalizeChatUrl(baseURL: string): string {
  const cleaned = sanitizeBaseUrl(baseURL).replace(/\/+$/, '');
  return `${cleaned}/chat/completions`;
}

export async function fetchAvailableModels(
  config: EllaConfig
): Promise<{ models: string[]; error?: string }> {
  if (OFFLINE_ONLY) return { models: ['ella-on-device'] };
  if (config.provider === 'cloud') {
    const ready = await checkServerHealth(true);
    return ready
      ? { models: ['gemini-4-hydrogen'] }
      : { models: [], error: 'Server GEMINI_API_KEY is not configured yet.' };
  }

  const baseURL = sanitizeBaseUrl(config.baseURL);
  if (!baseURL) {
    return { models: [], error: 'Base URL is empty.' };
  }
  if (config.provider !== 'local' && !sanitizeApiKey(config.apiKey)) {
    return { models: [], error: 'API key required for remote provider.' };
  }

  const controller = new AbortController();
  const timeout = Math.min(config.timeoutMs || 15_000, config.provider === 'local' ? 15_000 : 25_000);
  const timer = window.setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(normalizeModelsUrl(baseURL), {
      method: 'GET',
      headers: buildAuthHeaders(config),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        models: [],
        error: `HTTP ${res.status}: ${text.slice(0, 180) || res.statusText}`,
      };
    }
    const json = (await res.json()) as {
      data?: Array<{ id?: string; name?: string }>;
      models?: Array<{ id?: string; name?: string }>;
    };
    const rawList = json.data || json.models || [];
    const ids: string[] = rawList
      .map((item) => item.id || item.name || '')
      .filter((id): id is string => Boolean(id));
    localOfflineUntil = 0;
    return { models: ids };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('abort')) {
      return { models: [], error: `Timed out after ${Math.round(timeout / 1000)}s reaching ${baseURL}.` };
    }
    return {
      models: [],
      error: `Could not reach ${baseURL} from this browser (${msg}). On Zorin OS desktop, make sure the local server allows CORS or run inside the Ella desktop app.`,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function testProviderConnection(
  config: EllaConfig
): Promise<{ ok: boolean; message: string; models?: string[] }> {
  if (OFFLINE_ONLY) return { ok: true, message: 'On-device mode: no API key or server needed.' };
  resetLocalProbeCache();
  if (config.provider === 'cloud') {
    const ready = await checkServerHealth(true);
    return ready
      ? {
          ok: true,
          message: 'Connected — Ella Fast Cloud (Gemini 4 Hydrogen + Dhaka Bangla Neural TTS) is ready.',
          models: ['gemini-4-hydrogen'],
        }
      : {
          ok: false,
          message: 'Server GEMINI_API_KEY is not configured in Settings > Secrets.',
        };
  }
  const { models, error } = await fetchAvailableModels(config);
  if (error) {
    return { ok: false, message: error };
  }
  return {
    ok: true,
    message:
      models.length > 0
        ? `Connected — found ${models.length} model${models.length === 1 ? '' : 's'}.`
        : 'Connected to endpoint (no models listed yet).',
    models,
  };
}

function buildSystemPrompt(memories: MemoryItem[], language: EllaConfig['language']): string {
  const activeMemories = memories.filter((m) => m.enabled);
  const memBlock = activeMemories.length
    ? `\nKnown facts about Kaysin:\n${activeMemories.map((m) => `- ${m.key}: ${m.value}`).join('\n')}`
    : '';
  const langRule =
    language === 'bn'
      ? 'Always reply in warm, natural, conversational Dhaka Bangla (বাংলাদেশি প্রমিত কথ্য বাংলা). Avoid stiff literal translations; use natural sentence rhythm and standard Bangladeshi phrasing.'
      : language === 'en'
        ? 'Reply in clear, warm English.'
        : 'Match the user language: if the user writes in Bangla (বাংলা), reply in natural, warm everyday Dhaka Bangla. If in English, reply in English.';

  return `You are Ella, a calm, helpful desktop AI assistant for Zorin OS (Ubuntu/GNOME). Start every reply with exactly one emotion tag in square brackets, such as [happy], [warm], [curious], [thinking], [excited], [empathetic], or [calm]. ${langRule} Be honest about limits and prefer practical copy-paste terminal commands for Linux questions.${memBlock}`;
}

export interface StreamChatResult {
  content: string;
  thinking: string;
  emotion: EmotionTag;
  mode: 'live' | 'preview';
  toolCall?: { name: string; result: string };
}

function generateLocalPreviewReply(
  userText: string,
  memories: MemoryItem[],
  weather: WeatherData
): StreamChatResult {
  const lower = userText.toLowerCase();
  const bn = containsBangla(userText);

  if (lower.includes('weather') || userText.includes('আবহাওয়া') || userText.includes('বৃষ্টি')) {
    return {
      emotion: 'happy',
      thinking: 'User asked about current weather. Reading cached Dhaka forecast.',
      content: bn
        ? `${weather.city}-এ এখন তাপমাত্রা ${weather.temp} ডিগ্রি সেলসিয়াস, আকাশ "${weather.condition}"। আজ সর্বোচ্চ ${weather.high}° আর সর্বনিম্ন ${weather.low}° থাকতে পারে।`
        : `Right now in ${weather.city} it's ${weather.temp}°C and ${weather.condition}. High ${weather.high}°C, low ${weather.low}°C, humidity ${weather.humidity}%.`,
      mode: 'preview',
      toolCall: { name: 'get_weather', result: `${weather.city}: ${weather.temp}°C, ${weather.condition}` },
    };
  }

  if (lower.includes('qwen') || lower.includes('ollama') || lower.includes('gguf') || lower.includes('local')) {
    return {
      emotion: 'curious',
      thinking: 'User is asking about connecting a local Qwen model on Zorin OS.',
      content: bn
        ? 'তোমার Zorin OS টার্মিনালে API Configuration পেজের detection command-টা চালিয়ে পুরো আউটপুটটা ওখানে পেস্ট করো। আমি দেখে বলে দেব Qwen-টা Ollama, LM Studio নাকি .gguf ফাইল।'
        : 'Open API Configuration, run the Zorin OS detection command in your terminal, and paste the output into Qwen Diagnostics for exact copy-paste commands.',
      mode: 'preview',
    };
  }

  if (lower.includes('news') || userText.includes('খবর')) {
    return {
      emotion: 'warm',
      thinking: 'User asked for latest headlines.',
      content: bn
        ? 'আজকের মূল খবরগুলো Global News-এ সাজানো আছে — এআই চিপ, জলবায়ু পরিকল্পনা, আর ঢাকার মেট্রোরেলের নতুন রেকর্ড।'
        : 'Your latest headlines are ready in Global News — covering AI chips, the UN climate plan, and Dhaka metro ridership.',
      mode: 'preview',
      toolCall: { name: 'get_news', result: '5 headlines ready' },
    };
  }

  if (lower.includes('bangla') || lower.includes('বাংলা') || bn) {
    return {
      emotion: 'warm',
      thinking: 'Responding in natural conversational Dhaka Bangla.',
      content:
        'হ্যালো কায়সিন! আমি এলা — বলো, আজ কী নিয়ে কাজ করবে? বাংলা বা ইংরেজি যেকোনো ভাষায় বলো, আমি শুনছি।',
      mode: 'preview',
    };
  }

  if (lower.includes('memory') || lower.includes('remember')) {
    const count = memories.filter((m) => m.enabled).length;
    return {
      emotion: 'happy',
      thinking: 'Checking active persistent memories in localStorage.',
      content: `I have ${count} active memories saved — including your preference for natural Dhaka Bangla & English replies.`,
      mode: 'preview',
    };
  }

  return {
    emotion: 'happy',
    thinking: 'Local server unreachable; showing quick preview reply.',
    content:
      "Hello Kaysin! I'm Ella. Connect a local Ollama/Qwen server on Zorin OS or switch Provider to Ella Fast Cloud in API Configuration for live answers.",
    mode: 'preview',
  };
}

export async function autoCalibrateCharacterImage(
  imageDataUrl: string
): Promise<{
  calibration?: import('../types').CharacterCalibration;
  framing?: 'cutout' | 'portrait' | 'scene';
}> {
  if (OFFLINE_ONLY) return {};
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    const res = await fetch('/api/character/calibrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return {};
    return (await res.json()) as {
      calibration?: import('../types').CharacterCalibration;
      framing?: 'cutout' | 'portrait' | 'scene';
    };
  } catch {
    return {};
  }
}

export interface CircleSearchResult {
  title: string;
  summary: string;
  keyPoints: string[];
  detectedText: string;
  offline?: boolean;
}

export async function analyzeCircleSearch(
  imageDataUrl: string,
  prompt: string,
  language: 'auto' | 'en' | 'bn'
): Promise<CircleSearchResult> {
  if (OFFLINE_ONLY) {
    return {
      title: 'Screen Clip Saved On Device',
      summary: 'Cloud visual analysis is turned off in the phone build. The cropped clip is kept on this device so you can save it to Notes.',
      keyPoints: ['Cropped region captured locally on device', 'Tap "Save to Notes" to store it'],
      detectedText: '',
      offline: true,
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      title: 'Offline Screen Clip Saved',
      summary:
        'You are currently offline. Live AI visual summarization needs an internet connection, so you can save this cropped screen clip directly to your offline Notes.',
      keyPoints: ['Cropped region captured locally on device', 'Tap "Save to Notes" to store offline'],
      detectedText: '',
      offline: true,
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14_000);
    const res = await fetch('/api/vision/circle-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl, prompt, language }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as CircleSearchResult;
  } catch {
    return {
      title: 'Screen Selection Ready',
      summary:
        'Could not reach cloud vision right now. Save the cropped capture to Notes or retry when connected.',
      keyPoints: ['Local screen crop ready', 'Check API connection or retry'],
      detectedText: '',
      offline: true,
    };
  }
}

async function sendCloudChatStream(params: {
  config: EllaConfig;
  history: ChatMessage[];
  userText: string;
  memories: MemoryItem[];
  weather: WeatherData;
  conciseVoice?: boolean;
  onChunk?: (partial: { content: string; thinking: string; emotion: EmotionTag }) => void;
}): Promise<StreamChatResult | null> {
  const { config, history, userText, memories, weather, conciseVoice, onChunk } = params;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userText,
        language: config.language,
        memories: memories.filter((m) => m.enabled),
        weather,
        conciseVoice: Boolean(conciseVoice),
        history: history
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .slice(-10)
          .map((m) => ({ role: m.role, content: m.content })),
      }),
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      return null;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullRaw = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as { text?: string; error?: string };
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.text) {
            fullRaw += parsed.text;
            if (onChunk) {
              const { thinking, visible } = extractThinkBlocks(fullRaw);
              const { emotion, cleanText } = extractEmotionTag(visible);
              onChunk({ content: cleanText, thinking, emotion });
            }
          }
        } catch {
          // ignore partial JSON line
        }
      }
    }

    const { thinking, visible } = extractThinkBlocks(fullRaw);
    const { emotion, cleanText } = extractEmotionTag(visible);
    const finalText = cleanText.trim() || visible.trim();
    if (!finalText) return null;

    return {
      content: finalText,
      thinking,
      emotion: inferReplyEmotion(finalText, emotion),
      mode: 'live',
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function sendChatMessage(params: {
  config: EllaConfig;
  history: ChatMessage[];
  userText: string;
  memories: MemoryItem[];
  weather: WeatherData;
  conciseVoice?: boolean;
  onChunk?: (partial: { content: string; thinking: string; emotion: EmotionTag }) => void;
}): Promise<StreamChatResult> {
  const { config, history, userText, memories, weather, conciseVoice, onChunk } = params;

  // Phone build: always answer on-device, never call a remote API.
  if (OFFLINE_ONLY) {
    const local = generateLocalPreviewReply(userText, memories, weather);
    onChunk?.({ content: local.content, thinking: local.thinking, emotion: local.emotion });
    return local;
  }

  // Fast cloud path (zero local port hang)
  if (config.provider === 'cloud') {
    const cloudRes = await sendCloudChatStream(params);
    if (cloudRes) return cloudRes;
    const simulated = generateLocalPreviewReply(userText, memories, weather);
    onChunk?.({ content: simulated.content, thinking: simulated.thinking, emotion: simulated.emotion });
    return simulated;
  }

  const baseURL = sanitizeBaseUrl(config.baseURL);
  const isUntouchedLocal =
    config.provider === 'local' &&
    (baseURL.includes('127.0.0.1') || baseURL.includes('localhost')) &&
    Date.now() < localOfflineUntil;

  // If local server was recently unreachable, skip directly to fast cloud stream so responses have 0ms wait
  if (isUntouchedLocal) {
    const ready = await checkServerHealth();
    if (ready) {
      const cloudRes = await sendCloudChatStream(params);
      if (cloudRes) return cloudRes;
    }
    const simulated = generateLocalPreviewReply(userText, memories, weather);
    onChunk?.({ content: simulated.content, thinking: simulated.thinking, emotion: simulated.emotion });
    return simulated;
  }

  const canTryLive =
    Boolean(baseURL) &&
    (config.provider === 'local' || Boolean(sanitizeApiKey(config.apiKey)));

  if (!canTryLive) {
    const ready = await checkServerHealth();
    if (ready) {
      const cloudRes = await sendCloudChatStream(params);
      if (cloudRes) return cloudRes;
    }
    const simulated = generateLocalPreviewReply(userText, memories, weather);
    onChunk?.({ content: simulated.content, thinking: simulated.thinking, emotion: simulated.emotion });
    return simulated;
  }

  const controller = new AbortController();
  // Fast 1.2s connect timeout for unreachable 127.0.0.1 in cloud browser, while allowing long generation once connected
  const isLocal = config.provider === 'local';
  const timeout = isLocal ? Math.max(config.timeoutMs, 60_000) : Math.min(config.timeoutMs, 45_000);
  const timer = window.setTimeout(() => controller.abort(), timeout);
  const connectTimer = isLocal
    ? window.setTimeout(() => controller.abort(), 1400)
    : null;

  const payloadMessages = [
    { role: 'system', content: buildSystemPrompt(memories, config.language) + (conciseVoice ? ' Keep reply brief (1-3 sentences) for fast voice playback.' : '') },
    ...history
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userText },
  ];

  const attempt = async (includeTemp: boolean): Promise<StreamChatResult> => {
    const body: Record<string, unknown> = {
      model: config.model,
      messages: payloadMessages,
      stream: true,
      max_tokens: config.maxTokens || 1024,
    };
    if (includeTemp) body.temperature = config.temperature;

    const res = await fetch(normalizeChatUrl(baseURL), {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (connectTimer !== null) window.clearTimeout(connectTimer);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      if (includeTemp && res.status === 400 && errText.toLowerCase().includes('temperature')) {
        return attempt(false);
      }
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180) || res.statusText}`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const raw = json.choices?.[0]?.message?.content || '';
      const { thinking, visible } = extractThinkBlocks(raw);
      const { emotion, cleanText } = extractEmotionTag(visible);
      return { content: cleanText || raw, thinking, emotion, mode: 'live' };
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let fullRaw = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const parsed = JSON.parse(data) as {
            choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
          };
          const piece = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? '';
          if (piece) {
            fullRaw += piece;
            if (onChunk) {
              const { thinking, visible } = extractThinkBlocks(fullRaw);
              const { emotion, cleanText } = extractEmotionTag(visible);
              onChunk({ content: cleanText, thinking, emotion });
            }
          }
        } catch {
          // Skip malformed SSE chunk
        }
      }
    }

    const { thinking, visible } = extractThinkBlocks(fullRaw);
    const { emotion, cleanText } = extractEmotionTag(visible);
    const finalText = cleanText.trim() || visible.trim() || '(Empty response from model)';
    return {
      content: finalText,
      thinking,
      emotion: inferReplyEmotion(finalText, emotion),
      mode: 'live',
    };
  };

  try {
    return await attempt(true);
  } catch {
    if (isLocal) {
      localOfflineUntil = Date.now() + 30_000;
    }
    const ready = await checkServerHealth();
    if (ready) {
      const cloudRes = await sendCloudChatStream(params);
      if (cloudRes) return cloudRes;
    }
    const fallback = generateLocalPreviewReply(userText, memories, weather);
    onChunk?.({ content: fallback.content, thinking: fallback.thinking, emotion: fallback.emotion });
    return fallback;
  } finally {
    if (connectTimer !== null) window.clearTimeout(connectTimer);
    window.clearTimeout(timer);
  }
}

const CITY_COORDS: Record<string, { lat: number; lon: number; country: string }> = {
  Dhaka: { lat: 23.8103, lon: 90.4125, country: 'BD' },
  Chattogram: { lat: 22.3569, lon: 91.7832, country: 'BD' },
  Sylhet: { lat: 24.8949, lon: 91.8687, country: 'BD' },
  Rajshahi: { lat: 24.3745, lon: 88.6042, country: 'BD' },
  London: { lat: 51.5072, lon: -0.1276, country: 'GB' },
  Tokyo: { lat: 35.6762, lon: 139.6503, country: 'JP' },
};

function wmoToCondition(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Mist';
  if (code <= 67) return 'Rain Showers';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Heavy Rain';
  return 'Thunderstorm';
}

export async function fetchCityWeather(city: string, fallback: WeatherData): Promise<WeatherData> {
  const target = CITY_COORDS[city] || CITY_COORDS.Dhaka;
  if (OFFLINE_ONLY) return { ...fallback, city, country: target.country };
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${target.lat}&longitude=${target.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('weather fetch failed');
    const data = await res.json();
    const cur = data.current;
    const daily = data.daily;
    const hourly = data.hourly;
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return {
      city,
      country: target.country,
      temp: Math.round(cur.temperature_2m),
      feelsLike: Math.round(cur.apparent_temperature),
      humidity: Math.round(cur.relative_humidity_2m),
      windKmh: Math.round(cur.wind_speed_10m),
      condition: wmoToCondition(cur.weather_code),
      high: Math.round(daily.temperature_2m_max[0]),
      low: Math.round(daily.temperature_2m_min[0]),
      hourly: hourly.time.slice(0, 7).map((t: string, i: number) => ({
        time: t.slice(11, 16),
        temp: Math.round(hourly.temperature_2m[i]),
        condition: wmoToCondition(hourly.weather_code[i]),
      })),
      daily: daily.time.slice(0, 7).map((d: string, i: number) => ({
        day: i === 0 ? 'Today' : dayNames[new Date(d).getDay()],
        high: Math.round(daily.temperature_2m_max[i]),
        low: Math.round(daily.temperature_2m_min[i]),
        condition: wmoToCondition(daily.weather_code[i]),
      })),
      source: 'live',
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  } catch {
    return { ...fallback, city, country: target.country };
  } finally {
    window.clearTimeout(timer);
  }
}
