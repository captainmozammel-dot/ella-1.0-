import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  Terminal,
  Wrench,
  XCircle,
} from 'lucide-react';
import { PROVIDER_PRESETS, ZORIN_QWEN_DETECT_CMD } from '../../data/defaults';
import type { DiagnosticFinding, EllaConfig, ProviderType } from '../../types';
import { fetchAvailableModels, testProviderConnection } from '../../utils/aiClient';
import { inferProvider, parseQwenDiagnostic, sanitizeApiKey, sanitizeBaseUrl } from '../../utils/sanitize';

export const ApiConfigPage: React.FC<{
  config: EllaConfig;
  serverGeminiReady?: boolean;
  onChange: (patch: Partial<EllaConfig>) => void;
  onToast: (title: string, description?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  onConnectionResult: (ok: boolean) => void;
}> = ({ config, serverGeminiReady = false, onChange, onToast, onConnectionResult }) => {
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [diagInput, setDiagInput] = useState('');
  const [finding, setFinding] = useState<DiagnosticFinding | null>(null);

  const handleProviderChange = (provider: ProviderType) => {
    const preset = PROVIDER_PRESETS[provider];
    onChange({
      provider,
      baseURL: preset.baseURL,
      model: preset.defaultModel,
      timeoutMs: preset.timeoutMs,
    });
    setTestResult(null);
  };

  const handleKeyChange = (raw: string) => {
    const cleaned = sanitizeApiKey(raw);
    if (cleaned.startsWith('AIza') && config.provider !== 'gemini') {
      const preset = PROVIDER_PRESETS.gemini;
      onChange({
        apiKey: cleaned,
        provider: 'gemini',
        baseURL: preset.baseURL,
        model: preset.defaultModel,
        timeoutMs: preset.timeoutMs,
      });
      onToast('Auto-switched to Google Gemini', 'Detected AIza key prefix and sanitized hidden whitespace.', 'info');
      return;
    }
    onChange({ apiKey: cleaned });
  };

  const handleBaseUrlBlur = () => {
    const cleaned = sanitizeBaseUrl(config.baseURL);
    if (!cleaned) return;
    const inferred = inferProvider(cleaned, config.apiKey);
    onChange({ baseURL: cleaned, provider: inferred });
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    const { models: list, error } = await fetchAvailableModels(config);
    setLoadingModels(false);
    if (error) {
      onToast('Could not load models', error, 'warning');
      setTestResult({ ok: false, message: error });
      onConnectionResult(false);
      return;
    }
    setModels(list);
    if (list.length > 0 && !list.includes(config.model)) {
      onChange({ model: list[0] });
    }
    onToast('Models loaded', `Found ${list.length} available models.`, 'success');
  };

  const handleTest = async () => {
    setTesting(true);
    const res = await testProviderConnection(config);
    setTesting(false);
    setTestResult(res);
    onConnectionResult(res.ok);
    if (res.models && res.models.length > 0) setModels(res.models);
    onToast(res.ok ? 'Connection OK' : 'Connection check failed', res.message, res.ok ? 'success' : 'warning');
  };

  const copyText = (text: string, label = 'Copied to clipboard') => {
    navigator.clipboard?.writeText(text).then(
      () => onToast(label, undefined, 'success'),
      () => onToast('Copy failed', 'Select and copy the command manually.', 'warning')
    );
  };

  const runDiagnosis = () => {
    setFinding(parseQwenDiagnostic(diagInput));
  };

  const applyDiagnosis = () => {
    if (!finding) return;
    onChange({
      provider: 'local',
      baseURL: finding.suggestedBaseURL || 'http://127.0.0.1:11434/v1',
      model: finding.suggestedModel || config.model,
      timeoutMs: 600_000,
    });
    onToast('Applied local Qwen settings', `${finding.suggestedBaseURL || 'http://127.0.0.1:11434/v1'}`, 'success');
  };

  const preset = PROVIDER_PRESETS[config.provider];

  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">API Configuration</h2>
          <p className="text-xs text-white/60">
            Keys and URLs are sanitized automatically · Remote 45s timeout, Local 10m timeout
          </p>
        </div>
        <KeyRound className="w-5 h-5 text-white/60" />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-6">
        {/* Provider Form */}
        <section className="p-4 rounded-2xl bg-black/24 border border-white/12 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-white/75">Provider</span>
              <select
                value={config.provider}
                onChange={(e) => handleProviderChange(e.target.value as ProviderType)}
                className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white/35"
              >
                <option value="cloud" className="bg-slate-900">
                  {PROVIDER_PRESETS.cloud.label}
                </option>
                <option value="local" className="bg-slate-900">
                  {PROVIDER_PRESETS.local.label}
                </option>
                <option value="gemini" className="bg-slate-900">
                  {PROVIDER_PRESETS.gemini.label}
                </option>
                <option value="openai" className="bg-slate-900">
                  {PROVIDER_PRESETS.openai.label}
                </option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-white/75">Base URL</span>
              <input
                type="text"
                value={config.baseURL}
                disabled={config.provider === 'cloud'}
                onChange={(e) => onChange({ baseURL: e.target.value })}
                onBlur={handleBaseUrlBlur}
                placeholder="http://127.0.0.1:11434/v1"
                className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white font-mono-tabular focus:outline-none focus:border-white/35 disabled:opacity-60"
              />
            </label>
          </div>

          <p className="text-xs text-white/60 leading-relaxed">{preset.hint}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {config.provider === 'cloud' ? (
              <div className="rounded-xl bg-black/30 border border-white/15 px-3.5 py-2.5 flex flex-col justify-center">
                <span className="text-xs font-medium text-white/80">Server Gemini Status</span>
                <span className="text-xs text-emerald-300 mt-1">
                  {serverGeminiReady
                    ? 'Ready — streaming chat, Dhaka Bangla TTS & transcription active'
                    : 'Configured via Settings > Secrets (GEMINI_API_KEY)'}
                </span>
              </div>
            ) : (
              <label className="block">
                <span className="text-xs font-medium text-white/75">
                  API Key {config.provider === 'local' ? '(optional for local servers)' : '(auto-sanitized)'}
                </span>
                <input
                  type="password"
                  value={config.apiKey}
                  onChange={(e) => handleKeyChange(e.target.value)}
                  placeholder={config.provider === 'local' ? 'Not needed (dummy key sent)' : 'Paste key (AIza... or sk-...)'}
                  className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white font-mono-tabular focus:outline-none focus:border-white/35"
                />
              </label>
            )}

            <label className="block">
              <span className="text-xs font-medium text-white/75">Model</span>
              {models.length > 0 ? (
                <select
                  value={config.model}
                  onChange={(e) => onChange({ model: e.target.value })}
                  className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white font-mono-tabular focus:outline-none focus:border-white/35"
                >
                  {models.map((m) => (
                    <option key={m} value={m} className="bg-slate-900">
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={config.model}
                  onChange={(e) => onChange({ model: e.target.value })}
                  placeholder="qwen2.5:7b"
                  className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white font-mono-tabular focus:outline-none focus:border-white/35"
                />
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-white/75">
                Optional Local STT Server (faster-whisper / OpenAI /audio/transcriptions)
              </span>
              <input
                type="text"
                value={config.sttBaseURL}
                onChange={(e) => onChange({ sttBaseURL: sanitizeBaseUrl(e.target.value) })}
                placeholder="http://127.0.0.1:8001/v1"
                className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-white/35"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-white/75">
                Temperature ({config.temperature.toFixed(1)})
              </span>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.1"
                value={config.temperature}
                onChange={(e) => onChange({ temperature: Number(e.target.value) })}
                className="mt-3 w-full accent-blue-500 cursor-pointer"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleLoadModels}
              disabled={loadingModels}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`} />
              Load available models
            </button>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="flex items-center gap-2 px-4 py-2 rounded-xl accent-bg hover:brightness-110 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
            >
              Test connection
            </button>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                testResult.ok
                  ? 'bg-emerald-500/12 border-emerald-400/25 text-emerald-100'
                  : 'bg-amber-500/12 border-amber-400/25 text-amber-100'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-300" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              )}
              <span className="leading-relaxed">{testResult.message}</span>
            </div>
          )}
        </section>

        {/* Qwen Local Setup & Diagnostic Helper */}
        <section className="p-4 rounded-2xl bg-black/28 border border-white/15 space-y-4">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-sky-300" />
            <h3 className="text-sm font-semibold text-white">
              Local Qwen Setup &amp; Diagnostic Helper (Zorin OS)
            </h3>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            Run this detection command in your Zorin OS terminal to check Ollama, local OpenAI-compatible ports (11434, 1234, 8080, 8000, 5000), and .gguf files. Paste the output below for exact next steps.
          </p>

          <div className="rounded-xl bg-black/45 border border-white/12 p-3 relative">
            <button
              type="button"
              onClick={() => copyText(ZORIN_QWEN_DETECT_CMD, 'Detection command copied')}
              className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
            <pre className="text-[11.5px] text-sky-100/90 font-mono-tabular overflow-x-auto pr-16 leading-relaxed">
              {ZORIN_QWEN_DETECT_CMD}
            </pre>
          </div>

          <div>
            <label className="text-xs font-medium text-white/75 flex items-center gap-1.5 mb-1.5">
              <Terminal className="w-3.5 h-3.5" />
              Paste terminal output or error message
            </label>
            <textarea
              value={diagInput}
              onChange={(e) => setDiagInput(e.target.value)}
              rows={4}
              placeholder="Paste `ollama list`, curl /v1/models output, a .gguf path, or an exact error message..."
              className="w-full bg-black/35 border border-white/15 rounded-xl p-3 text-xs text-white font-mono-tabular placeholder:text-white/40 focus:outline-none focus:border-white/35 resize-y"
            />
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={runDiagnosis}
                className="px-4 py-2 rounded-xl accent-bg hover:brightness-110 text-xs font-medium text-white cursor-pointer"
              >
                Analyze output
              </button>
              <button
                type="button"
                onClick={() =>
                  setDiagInput(
                    '=== OLLAMA ===\n/usr/local/bin/ollama\nNAME            ID       SIZE\nqwen2.5:7b      845dbda  4.7 GB\n--- Port 11434 ---\n{"data":[{"id":"qwen2.5:7b"}]}'
                  )
                }
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/16 text-xs text-white/80 cursor-pointer"
              >
                Load sample Ollama output
              </button>
            </div>
          </div>

          {finding && (
            <div className="p-4 rounded-xl bg-black/40 border border-sky-400/25 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-white">{finding.headline}</h4>
                {finding.suggestedBaseURL && (
                  <button
                    type="button"
                    onClick={applyDiagnosis}
                    className="px-3 py-1.5 rounded-lg accent-bg hover:brightness-110 text-xs font-medium text-white cursor-pointer"
                  >
                    Apply settings
                  </button>
                )}
              </div>
              <p className="text-xs text-white/80 leading-relaxed">{finding.summary}</p>
              {finding.commands.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-white/65">
                    <span>{item.label}</span>
                    <button
                      type="button"
                      onClick={() => copyText(item.command, 'Command copied')}
                      className="text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-black/50 border border-white/10 text-[11.5px] font-mono-tabular text-emerald-200 overflow-x-auto">
                    {item.command}
                  </pre>
                  {item.note && <p className="text-[11px] text-white/55">{item.note}</p>}
                </div>
              ))}
              <p className="text-xs text-sky-200/90 pt-1">Next step: {finding.nextStep}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
