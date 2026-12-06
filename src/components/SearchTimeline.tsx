import React from 'react';
import { AlertTriangle, ArrowRight, Clock, SearchX } from 'lucide-react';
import type { SearchHit } from '../lib/types.ts';
import { GAP_META, MODE_META, SEGMENT_META } from './badges.ts';

interface SearchTimelineProps {
  query: string;
  hits: SearchHit[];
  loading: boolean;
  onJumpToHit: (date: string, sessionId: string) => void;
  onEntityClick: (query: string) => void;
  onClear: () => void;
}

export const SearchTimeline: React.FC<SearchTimelineProps> = React.memo(
  ({ query, hits, loading, onJumpToHit, onEntityClick, onClear }) => {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              {query ? `「${query}」跨日催化时间线` : '多维筛选结果'}
            </h2>
            <span className="px-2 py-0.5 rounded-full text-xs font-mono font-semibold tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {loading ? '检索中…' : `${hits.length} 条命中`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
          >
            清空筛选并返回简报 (Esc)
          </button>
        </div>

        {!loading && hits.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] p-10 text-center">
            <SearchX className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              没有匹配的历史催化记录
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              试试更换股票代码、中文简称（如 寒武纪 / NVDA / DeepSeek）或放宽筛选条件
            </p>
          </div>
        ) : (
          <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
            {hits.map((hit) => {
              const gapMeta = GAP_META[hit.gapLevel];
              const modeMeta = MODE_META[hit.mode];
              return (
                <div key={hit.id} className="relative">
                  <span
                    className={`absolute -left-5 top-4 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#070b14] ${
                      hit.isReversal
                        ? 'bg-cyan-500'
                        : hit.gapLevel === 'high'
                          ? 'bg-rose-500'
                          : hit.gapLevel === 'crowded'
                            ? 'bg-amber-500'
                            : 'bg-sky-500'
                    }`}
                  />
                  <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0d1526] p-4 hover:border-sky-400/70 dark:hover:border-sky-500/50 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                          {hit.date} {hit.time}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold border ${modeMeta.badgeClass}`}>
                          {modeMeta.short}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10.5px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {hit.kind.toUpperCase()}
                        </span>
                        {hit.isReversal && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/35">
                            <AlertTriangle className="w-3 h-3" />
                            辟谣/反转
                          </span>
                        )}
                        {hit.gapLevel !== 'unknown' && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${gapMeta.badgeClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${gapMeta.dotClass}`} />
                            {hit.gapLabel || gapMeta.label}
                          </span>
                        )}
                        {hit.segments.map((s) => (
                          <span
                            key={s}
                            className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold border ${SEGMENT_META[s].badgeClass}`}
                          >
                            {SEGMENT_META[s].label}
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => onJumpToHit(hit.date, hit.sessionId)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer shrink-0"
                      >
                        定位原简报
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h3
                      onClick={() => onJumpToHit(hit.date, hit.sessionId)}
                      className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-slate-50 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer leading-snug mb-1.5"
                    >
                      {hit.title}
                    </h3>

                    {hit.snippet && (
                      <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                        {hit.snippet}
                      </p>
                    )}

                    {hit.entities.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2.5">
                        {hit.entities.map((ent, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => onEntityClick(ent.query)}
                            className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-sky-400 cursor-pointer"
                          >
                            {ent.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  },
);

SearchTimeline.displayName = 'SearchTimeline';
