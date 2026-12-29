import type { DiagnosticFinding, EmotionTag, ProviderType } from '../types';

/**
 * Removes hidden newlines, tabs, quotes, and surrounding whitespace from pasted API keys.
 */
export function sanitizeApiKey(raw: string): string {
  return raw
    .replace(/[\r\n\t\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^["']|["']$/g, '');
}

/**
 * Trims spaces/newlines and removes trailing slashes except when Gemini /openai/ needs it.
 */
export function sanitizeBaseUrl(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned) return '';
  return cleaned.replace(/\s+/g, '');
}

/**
 * Infers provider from Base URL host or AIza key prefix.
 */
export function inferProvider(baseURL: string, apiKey?: string): ProviderType {
  const key = sanitizeApiKey(apiKey || '');
  if (key.startsWith('AIza')) return 'gemini';

  const url = sanitizeBaseUrl(baseURL).toLowerCase();
  if (url.includes('generativelanguage.googleapis.com')) return 'gemini';
  if (
    url.includes('127.0.0.1') ||
    url.includes('localhost') ||
    url.includes('0.0.0.0') ||
    url.includes(':11434') ||
    url.includes(':1234') ||
    url.includes(':8080') ||
    url.includes(':8000')
  ) {
    return 'local';
  }
  return 'openai';
}

const VALID_EMOTIONS: EmotionTag[] = [
  'neutral',
  'happy',
  'warm',
  'curious',
  'thinking',
  'excited',
  'calm',
  'empathetic',
  'listening',
];

/**
 * Extracts and strips a leading emotion tag such as [happy] from an assistant reply.
 */
export function extractEmotionTag(text: string): { emotion: EmotionTag; cleanText: string } {
  const match = text.match(/^\s*\[([a-zA-Z_-]+)\]\s*/);
  if (!match) {
    return { emotion: 'neutral', cleanText: text };
  }
  const candidate = match[1].toLowerCase() as EmotionTag;
  const emotion: EmotionTag = VALID_EMOTIONS.includes(candidate) ? candidate : 'neutral';
  return {
    emotion,
    cleanText: text.slice(match[0].length),
  };
}

/**
 * Strips Qwen-style <think>...</think> reasoning blocks (including unclosed trailing chunks while streaming).
 */
export function extractThinkBlocks(text: string): { thinking: string; visible: string } {
  const thoughts: string[] = [];
  let visible = text.replace(/<think>([\s\S]*?)<\/think>/gi, (_, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed) thoughts.push(trimmed);
    return '';
  });

  // Handle streaming partial <think> without closing </think>
  const openIdx = visible.toLowerCase().indexOf('<think>');
  if (openIdx !== -1) {
    const partial = visible.slice(openIdx + 7).trim();
    if (partial) thoughts.push(partial);
    visible = visible.slice(0, openIdx);
  }

  return {
    thinking: thoughts.join('\n\n'),
    visible: visible.trimStart(),
  };
}

export function containsBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

/**
 * Deterministic diagnostic parser for Kaysin's Zorin OS Qwen detection output or error messages.
 */
export function parseQwenDiagnostic(rawOutput: string): DiagnosticFinding {
  const text = rawOutput.trim();
  const lower = text.toLowerCase();

  if (!text) {
    return {
      runtime: 'unknown',
      headline: 'Paste detection output or error text to diagnose',
      summary: 'Run the copy-paste Zorin OS detection command above and paste the entire terminal output here.',
      commands: [],
      nextStep: 'Paste output and press Analyze.',
    };
  }

  // Check for common error messages first
  if (lower.includes('does not support tools')) {
    return {
      runtime: 'error',
      headline: 'Model rejected tool calling (400)',
      summary: 'Your local Qwen model or server build does not advertise tool support. Ella automatically retries without tools, or you can pick a Qwen 2.5 Instruct model.',
      commands: [
        {
          label: 'Switch to Qwen 2.5 Instruct in Ollama',
          command: 'ollama pull qwen2.5:7b-instruct',
          note: 'Good Bangla + English + tool calling balance for ~6-8 GB VRAM/RAM.',
        },
      ],
      nextStep: 'Leave Provider on Local and press Test connection again.',
    };
  }

  if (lower.includes('connection refused') || lower.includes('econnrefused')) {
    return {
      runtime: 'error',
      headline: 'Connection refused on local port',
      summary: 'The local server is not listening yet on that port, or it is bound only to a different address.',
      commands: [
        {
          label: 'Start Ollama service',
          command: 'sudo systemctl start ollama && curl -s http://127.0.0.1:11434/v1/models',
        },
        {
          label: 'Check what ports are listening',
          command: 'ss -tlnp | grep -E "11434|1234|8080|8000"',
        },
      ],
      nextStep: 'Start your server first, then press Load available models in API Configuration.',
    };
  }

  if (lower.includes('401') || lower.includes('api_key_invalid') || lower.includes('invalid api key')) {
    return {
      runtime: 'error',
      headline: 'API key rejected (401 / Invalid key)',
      summary: 'Remote endpoint rejected the key. Make sure no hidden spaces/newlines are pasted. If you want your local Qwen model, switch Provider to Local — no key is needed.',
      commands: [
        {
          label: 'Confirm local Ollama works without a key',
          command: 'curl -s http://127.0.0.1:11434/v1/models',
        },
      ],
      nextStep: 'Choose Provider = Local for Qwen, or re-paste a clean key for Gemini/OpenAI.',
    };
  }

  // Detect Ollama model listing
  const ollamaModelMatch = text.match(/\b(qwen[\w.:/-]*)\b/i);
  if ((lower.includes('ollama') && !lower.includes('ollama not installed') && lower.includes('11434')) || (lower.includes('name') && lower.includes('id') && ollamaModelMatch)) {
    const model = ollamaModelMatch ? ollamaModelMatch[1] : 'qwen2.5:7b';
    return {
      runtime: 'ollama',
      headline: `Ollama detected — ${model}`,
      summary: 'Ollama serves an OpenAI-compatible endpoint on port 11434. Ella can connect with no API key.',
      suggestedBaseURL: 'http://127.0.0.1:11434/v1',
      suggestedModel: model,
      commands: [
        {
          label: 'Verify /v1/models responds',
          command: 'curl -s http://127.0.0.1:11434/v1/models | head -c 500',
        },
        {
          label: 'Quick Bangla + English smoke test',
          command: `ollama run ${model} "Say hello in English and Bangla in one short line."`,
        },
      ],
      nextStep: 'Click "Apply settings" below, then press Load available models and Test connection.',
    };
  }

  // Detect LM Studio (port 1234)
  if (lower.includes('port 1234') && (lower.includes('"data"') || lower.includes('"object":"list"') || ollamaModelMatch)) {
    const model = ollamaModelMatch ? ollamaModelMatch[1] : '';
    return {
      runtime: 'lmstudio',
      headline: 'LM Studio server detected on port 1234',
      summary: 'LM Studio exposes an OpenAI-compatible /v1 API locally. No API key is needed.',
      suggestedBaseURL: 'http://127.0.0.1:1234/v1',
      suggestedModel: model || 'qwen2.5-7b-instruct',
      commands: [
        {
          label: 'Test LM Studio models list',
          command: 'curl -s http://127.0.0.1:1234/v1/models',
        },
      ],
      nextStep: 'Click "Apply settings", then Load available models in API Configuration.',
    };
  }

  // Detect llama.cpp / vLLM / generic port 8080/8000
  const portMatch = text.match(/---\s*port\s+(8080|8000|5000)\s*---\s*(?!no response)(\{[\s\S]*?\})/i);
  if (portMatch) {
    const port = portMatch[1];
    return {
      runtime: 'llamacpp',
      headline: `OpenAI-compatible server detected on port ${port}`,
      summary: `Found a live /v1/models response on http://127.0.0.1:${port}/v1.`,
      suggestedBaseURL: `http://127.0.0.1:${port}/v1`,
      suggestedModel: ollamaModelMatch ? ollamaModelMatch[1] : 'qwen',
      commands: [
        {
          label: `Check port ${port} response`,
          command: `curl -s http://127.0.0.1:${port}/v1/models`,
        },
      ],
      nextStep: 'Click "Apply settings", then Load available models and Test connection.',
    };
  }

  // Detect standalone .gguf file
  const ggufMatch = text.match(/(\/[^\s'"]+\.gguf)/i);
  if (ggufMatch) {
    const ggufPath = ggufMatch[1];
    return {
      runtime: 'gguf-only',
      headline: 'Found standalone .gguf model file',
      summary: `No running server answered, but a GGUF file was found at ${ggufPath}. You can either import it into Ollama or serve it directly with llama-server.`,
      suggestedBaseURL: 'http://127.0.0.1:11434/v1',
      suggestedModel: 'ella-qwen',
      commands: [
        {
          label: 'Option A: Import .gguf into Ollama',
          command: `printf 'FROM "${ggufPath}"\\n' > /tmp/Modelfile && ollama create ella-qwen -f /tmp/Modelfile && ollama list`,
          note: 'Easiest if Ollama is installed — stays running as a service.',
        },
        {
          label: 'Option B: Install Ollama if missing',
          command: 'curl -fsSL https://ollama.com/install.sh | sh',
        },
        {
          label: 'Option C: Run llama-server directly on port 8080',
          command: `llama-server -m "${ggufPath}" --host 127.0.0.1 --port 8080 -c 4096`,
          note: 'If using llama-server, set Base URL to http://127.0.0.1:8080/v1.',
        },
      ],
      nextStep: 'Run Option A (or C) in Zorin OS Terminal, then click "Apply settings" and test connection.',
    };
  }

  return {
    runtime: 'unknown',
    headline: 'No running Qwen server detected yet',
    summary: 'Ollama, LM Studio, port 8080/8000, and .gguf files did not match in the pasted text. Check where your Qwen weights are stored.',
    commands: [
      {
        label: 'Search wider for Qwen / GGUF / safetensors files',
        command: 'find /home /opt /usr/share -iname "*qwen*" 2>/dev/null | head -n 30',
      },
      {
        label: 'Check running AI processes',
        command: 'ps aux | grep -iE "ollama|llama|lmstudio|vllm|python.*qwen" | grep -v grep',
      },
    ],
    nextStep: 'Run those two commands and paste the output here for an exact match.',
  };
}
