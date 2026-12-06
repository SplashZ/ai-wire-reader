import React from 'react';
import { AlertTriangle, Layers, Sparkles, Tag } from 'lucide-react';
import type { P0Item } from '../lib/types.ts';
import { entitySentimentClass, GAP_META, SEGMENT_META } from './badges.ts';
import { MarkdownView } from './MarkdownView.tsx';

interface P0CardProps {
  item: P0Item;
  colorScheme: 'cn' | 'us';
  onEntityClick: (query: string) => void;
}

export const P0Card: React.FC<P0CardProps> = React.memo(({ item, colorScheme, onEntityClick }) => {
  const gapMeta = GAP_META[item.gapLevel];
  const borderAccent = item.isReversal
    ? 'border-l-cyan-500 dark:border-l-cyan-400'
    : gapMeta.borderAccent;

  const hasMapping = Boolean(
    item.directHitsRaw || item.sectorRippleRaw || item.mappingExtraLines.length > 0,
  );
  const hasStructuredFields = Boolean(
    item.sources.length > 0 || item.coreFacts || item.domesticCheck || hasMapping,
  );

  return (
    <article
      className={`rounded-xl border border-slate-200/90 dark:border-slate-800/90 border-l-4 ${borderAccent} bg-white dark:bg-[#0d1526] p-4 sm:p-5 shadow-xs ${gapMeta.cardOpacity}`}
    >
      {/* Top badges */}
      <div className="flex flex-wrap items-center gap-1.5 mb-2">
        {item.isReversal && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 border border-cyan-500/40">
            <AlertTriangle className="w-3 h-3" />
            {item.reversalTag || '辟谣 / 反转'}
          </span>
        )}
        {item.gapLevel !== 'unknown' && (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${gapMeta.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${gapMeta.dotClass}`} />
            {item.gapLabel || gapMeta.label}
          </span>
        )}
        {item.segments.map((seg) => (
          <span
            key={seg}
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${SEGMENT_META[seg].badgeClass}`}
          >
            {SEGMENT_META[seg].label}
          </span>
        ))}
      </div>

      {/* Title (rendered strictly once) */}
      <h4 className="text-[15.5px] sm:text-base font-bold leading-snug text-slate-900 dark:text-slate-50 mb-2.5">
        {item.title}
      </h4>

      {/* Multi-source lines (lossless inline markdown preserves all links) */}
      {item.sources.length > 0 && (
        <div className="space-y-1 mb-3">
          {item.sources.map((src, si) => (
            <div
              key={si}
              className="text-xs font-mono tabular-nums text-sky-700 dark:text-sky-400"
            >
              <MarkdownView
                content={src}
                className="!text-xs !leading-relaxed [&>p]:!my-0 [&>p]:!text-sky-700 dark:[&>p]:!text-sky-400 [&_a]:!no-underline [&_a]:inline-flex [&_a]:items-center [&_a]:px-1.5 [&_a]:py-0.5 [&_a]:rounded [&_a]:bg-sky-50 dark:[&_a]:bg-sky-500/12 [&_a]:border [&_a]:border-sky-200 dark:[&_a]:border-sky-500/30 [&_a]:text-sky-700 dark:[&_a]:text-sky-300"
              />
            </div>
          ))}
        </div>
      )}

      {/* Structured body OR bodyMarkdown fallback (never repeats title!) */}
      {hasStructuredFields ? (
        <div className="space-y-3">
          {(item.coreFacts || item.domesticCheck) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              {item.coreFacts && (
                <div
                  className={`${
                    item.domesticCheck ? 'lg:col-span-7' : 'lg:col-span-12'
                  } rounded-lg bg-slate-50/90 dark:bg-slate-900/65 border border-slate-200/70 dark:border-slate-800/80 p-3`}
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                    核心事实
                  </div>
                  <div className="text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                    <MarkdownView content={item.coreFacts} className="!text-[13.5px] [&>p]:!my-0 [&>ul]:!my-1" />
                  </div>
                </div>
              )}
              {item.domesticCheck && (
                <div
                  className={`${
                    item.coreFacts ? 'lg:col-span-5' : 'lg:col-span-12'
                  } rounded-lg bg-slate-50/90 dark:bg-slate-900/65 border border-slate-200/70 dark:border-slate-800/80 p-3`}
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                    国内信息差 / 发酵度
                  </div>
                  <div className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">
                    <MarkdownView content={item.domesticCheck} className="!text-[13px] [&>p]:!my-0" />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Supply-chain mapping: full lossless prose once + compact deduplicated clickable ticker bar */}
          {hasMapping && (
            <div className="rounded-lg bg-sky-50/50 dark:bg-slate-900/85 border border-sky-200/70 dark:border-sky-500/25 p-3 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                <Layers className="w-3.5 h-3.5" />
                产业链多空映射
              </div>

              {item.directHitsRaw && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-0.5">
                    核心直击（原文点名）
                  </div>
                  <MarkdownView
                    content={item.directHitsRaw}
                    className="!text-[13px] [&>p]:!my-0 text-slate-600 dark:text-slate-300"
                  />
                </div>
              )}

              {item.sectorRippleRaw && (
                <div className={item.directHitsRaw ? 'pt-2 border-t border-sky-200/60 dark:border-slate-800/90' : ''}>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-0.5">
                    板块扩散（上下游联动）
                  </div>
                  <MarkdownView
                    content={item.sectorRippleRaw}
                    className="!text-[13px] [&>p]:!my-0 text-slate-600 dark:text-slate-300"
                  />
                </div>
              )}

              {item.mappingExtraLines.length > 0 && (
                <div className={item.directHitsRaw || item.sectorRippleRaw ? 'pt-2 border-t border-sky-200/60 dark:border-slate-800/90' : ''}>
                  <MarkdownView
                    content={item.mappingExtraLines.join('\n')}
                    className="!text-[13px] [&>p]:!my-0 [&>ul]:!my-1 text-slate-600 dark:text-slate-300"
                  />
                </div>
              )}

              {item.entities.length > 0 && (
                <div className="pt-2 border-t border-sky-200/60 dark:border-slate-800/90 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 mr-1">
                    <Tag className="w-3 h-3" />
                    快捷追踪：
                  </span>
                  {item.entities.map((ent, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onEntityClick(ent.query)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-medium border transition-colors cursor-pointer tabular-nums ${entitySentimentClass(
                        ent.sentiment,
                        colorScheme,
                      )}`}
                      title={`点击查看「${ent.query}」的跨日历史催化时间线`}
                    >
                      {ent.sentiment === 'positive' && <span className="font-bold">+</span>}
                      {ent.sentiment === 'negative' && <span className="font-bold">-</span>}
                      <span>{ent.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {item.extraLines.length > 0 && (
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800/70">
              <MarkdownView content={item.extraLines.join('\n')} className="!text-[13px]" />
            </div>
          )}
        </div>
      ) : item.bodyMarkdown ? (
        <MarkdownView content={item.bodyMarkdown} />
      ) : null}
    </article>
  );
});

P0Card.displayName = 'P0Card';

export const EmptyP0Banner: React.FC<{ note: string }> = ({ note }) => (
  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 px-4 py-3.5 flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
    <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
    <span>{note}</span>
  </div>
);
