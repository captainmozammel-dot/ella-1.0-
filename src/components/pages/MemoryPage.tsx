import React, { useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import type { MemoryItem } from '../../types';

export const MemoryPage: React.FC<{
  memories: MemoryItem[];
  onAdd: (item: Omit<MemoryItem, 'id' | 'createdAt'>) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onExport: () => void;
}> = ({ memories, onAdd, onToggle, onDelete, onExport }) => {
  const [search, setSearch] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [category, setCategory] = useState<MemoryItem['category']>('Preference');

  const filtered = memories.filter((m) => {
    const q = search.trim().toLowerCase();
    return !q || m.key.toLowerCase().includes(q) || m.value.toLowerCase().includes(q);
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim() || !valueInput.trim()) return;
    onAdd({
      key: keyInput.trim(),
      value: valueInput.trim(),
      category,
      enabled: true,
    });
    setKeyInput('');
    setValueInput('');
  };

  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Memory</h2>
          <p className="text-xs text-white/60">
            Stored locally in this browser · Injected into Ella&apos;s system prompt when active
          </p>
        </div>

        <button
          type="button"
          onClick={onExport}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export JSON
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-5">
        {/* Add memory form */}
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-2xl bg-black/25 border border-white/12 grid grid-cols-1 sm:grid-cols-12 gap-3"
        >
          <input
            type="text"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Label (e.g. Preferred language)"
            className="sm:col-span-4 bg-black/30 border border-white/15 rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
          />
          <input
            type="text"
            value={valueInput}
            onChange={(e) => setValueInput(e.target.value)}
            placeholder="What Ella should remember..."
            className="sm:col-span-5 bg-black/30 border border-white/15 rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as MemoryItem['category'])}
            className="sm:col-span-2 bg-black/30 border border-white/15 rounded-xl px-2.5 py-2 text-sm text-white focus:outline-none"
          >
            <option value="Preference" className="bg-slate-900">Preference</option>
            <option value="Personal" className="bg-slate-900">Personal</option>
            <option value="System" className="bg-slate-900">System</option>
            <option value="Project" className="bg-slate-900">Project</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-1 rounded-xl accent-bg hover:brightness-110 text-white flex items-center justify-center py-2 cursor-pointer"
            aria-label="Add memory"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-white/50 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter saved memories..."
            className="w-full sm:w-72 pl-8 pr-3 py-1.5 rounded-lg bg-black/25 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
          />
        </div>

        {/* List */}
        <div className="space-y-2.5">
          {filtered.map((mem) => (
            <div
              key={mem.id}
              className={`p-3.5 rounded-2xl border transition-colors flex items-start justify-between gap-4 ${
                mem.enabled
                  ? 'bg-black/25 border-white/12'
                  : 'bg-black/12 border-white/6 opacity-60'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-white/55">
                  <span className="font-semibold text-white/95 text-[13.5px]">{mem.key}</span>
                  <span>·</span>
                  <span>{mem.category}</span>
                  <span>·</span>
                  <span className="tabular-nums">{mem.createdAt}</span>
                </div>
                <p className="text-sm text-white/80 mt-1 leading-relaxed">{mem.value}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggle(mem.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                    mem.enabled
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/25'
                      : 'bg-white/10 text-white/60 border border-white/15'
                  }`}
                >
                  {mem.enabled ? 'Active' : 'Paused'}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(mem.id)}
                  className="p-1.5 rounded-lg text-white/50 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  aria-label="Delete memory"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
