import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Mic,
  SendHorizontal,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { ChatMessage, ConnectionStatus } from '../../types';

const QUICK_PROMPTS = [
  'How do I connect my local Qwen model?',
  'আজকের ঢাকার আবহাওয়া কেমন?',
  'বাংলায় নিজের পরিচয় দাও',
  'Summarize latest news headlines',
];

export const ChatPage: React.FC<{
  messages: ChatMessage[];
  input: string;
  onInputChange: (val: string) => void;
  onSend: (text?: string) => void;
  onClear: () => void;
  onSpeak: (text: string) => void;
  onCopy: (text: string) => void;
  isListening: boolean;
  onToggleMic: () => void;
  isSending: boolean;
  status: ConnectionStatus;
  modelName: string;
}> = ({
  messages,
  input,
  onInputChange,
  onSend,
  onClear,
  onSpeak,
  onCopy,
  isListening,
  onToggleMic,
  isSending,
  status,
  modelName,
}) => {
  const [expandedThink, setExpandedThink] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const toggleThink = (id: string) => {
    setExpandedThink((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-white/12 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-white">AI Chat</h2>
          <p className="text-xs text-white/60 truncate">
            {modelName || 'No model selected'} · English &amp; বাংলা ·{' '}
            {status === 'online' ? 'Connected' : status === 'no-key' ? 'Preview mode' : 'Check connection'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white/80 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const showThink = Boolean(expandedThink[msg.id]);

          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? 'accent-bg text-white shadow-lg'
                    : 'bg-black/30 border border-white/12 text-white/95'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center justify-between gap-3 mb-1.5 text-[11px] text-white/55">
                    <span>
                      Ella{msg.emotion && msg.emotion !== 'neutral' ? ` · ${msg.emotion}` : ''} · {msg.timestamp}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSpeak(msg.content)}
                        className="p-1 hover:text-white transition-colors cursor-pointer"
                        title="Read aloud"
                        aria-label="Read message aloud"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopy(msg.content)}
                        className="p-1 hover:text-white transition-colors cursor-pointer"
                        title="Copy"
                        aria-label="Copy message"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {msg.thinking && !isUser && (
                  <div className="mb-2">
                    <button
                      type="button"
                      onClick={() => toggleThink(msg.id)}
                      className="inline-flex items-center gap-1 text-[11px] text-sky-200/80 hover:text-sky-100 cursor-pointer"
                    >
                      {showThink ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      Reasoning trace
                    </button>
                    {showThink && (
                      <div className="mt-1.5 p-2.5 rounded-lg bg-black/35 border border-white/10 text-[11.5px] text-white/70 whitespace-pre-wrap font-mono-tabular">
                        {msg.thinking}
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                  {msg.content}
                  {msg.isStreaming && (
                    <span className="inline-block w-1.5 h-4 ml-1 bg-sky-300 align-middle animate-pulse" />
                  )}
                </p>

                {msg.toolCall && (
                  <p className="mt-2 pt-2 border-t border-white/10 text-[11px] text-white/60 font-mono-tabular">
                    Tool: {msg.toolCall.name} → {msg.toolCall.result}
                  </p>
                )}

                {isUser && (
                  <div className="text-[10.5px] text-white/75 text-right mt-1">{msg.timestamp}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Prompts */}
      <div className="px-5 pb-2 flex items-center gap-2 overflow-x-auto ella-scroll shrink-0">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSend(prompt)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 border border-white/12 text-[12px] text-white/85 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="p-4 pt-2 border-t border-white/10 flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMic}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer border ${
            isListening
              ? 'bg-rose-500 border-rose-200 text-white'
              : 'bg-white/12 hover:bg-white/20 border-white/20 text-sky-200'
          }`}
          aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
        >
          <Mic className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="Message Ella in English or বাংলা..."
          className="flex-1 min-w-0 bg-black/25 border border-white/15 rounded-xl px-4 py-2.5 text-[14px] text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
        />
        <button
          type="button"
          onClick={() => onSend()}
          disabled={isSending}
          className="px-4 py-2.5 rounded-xl accent-bg hover:brightness-110 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <SendHorizontal className="w-4 h-4" />
          Send
        </button>
      </div>
    </div>
  );
};
