import React, { useMemo, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, Search } from 'lucide-react';
import type { NewsItem } from '../../types';

const CATEGORIES = ['All', 'World', 'Tech', 'Climate', 'Bangladesh'] as const;

const ArticleThumb: React.FC<{ item: NewsItem; className: string }> = ({ item, className }) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`${className} rounded-xl border border-white/20 shrink-0 overflow-hidden bg-slate-900/40 flex items-center justify-center`}
    >
      {!failed && item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.title}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${item.gradient} flex items-center justify-center`}
        >
          <Globe className="w-6 h-6 text-white/80" />
        </div>
      )}
    </div>
  );
};

export const NewsPage: React.FC<{
  news: NewsItem[];
  selected: NewsItem | null;
  onSelect: (item: NewsItem | null) => void;
  onRefresh: () => void;
}> = ({ news, selected, onSelect, onRefresh }) => {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return news.filter((item) => {
      const catOk = category === 'All' || item.category === category;
      const q = query.trim().toLowerCase();
      const qOk =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [news, category, query]);

  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Global News</h2>
          <p className="text-xs text-white/60">
            RSS feed preview snapshot · BBC, Reuters, The Daily Star
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search headlines..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-black/25 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-white/35 w-44"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Category tabs */}
      <div className="px-5 py-2.5 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto shrink-0">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              category === cat ? 'accent-bg text-white' : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-3">
        {selected && (
          <div className="p-4 rounded-2xl bg-black/35 border border-white/18 mb-4">
            <div className="flex flex-col sm:flex-row items-start gap-4">
              <ArticleThumb item={selected} className="w-full sm:w-48 aspect-[4/3]" />
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-white/60">
                      {selected.source} · {selected.category} · {selected.publishedAt} · {selected.readTime}
                    </p>
                    <h3 className="font-display text-base font-semibold text-white mt-1">
                      {selected.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelect(null)}
                    className="text-xs text-white/60 hover:text-white px-2 py-1 cursor-pointer shrink-0"
                  >
                    Close
                  </button>
                </div>
                <p className="text-sm text-white/85 leading-relaxed mt-2.5">{selected.summary}</p>
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 mt-3 text-xs font-medium text-sky-300 hover:text-sky-200"
                >
                  Read original article
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="text-center py-12 text-white/60 text-sm">
            No headlines match your filter.
          </div>
        ) : (
          filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item)}
              className="w-full flex items-center gap-4 p-3 rounded-2xl bg-black/22 hover:bg-white/10 border border-white/10 transition-colors text-left cursor-pointer"
            >
              <ArticleThumb item={item} className="w-28 aspect-[4/3]" />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold text-white leading-snug">{item.title}</p>
                <p className="text-xs text-white/65 mt-1 line-clamp-1">{item.summary}</p>
                <p className="text-[11px] text-white/50 mt-1">
                  {item.source} · {item.category} · {item.publishedAt}
                </p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
