import React from 'react';
import { AlertTriangle, ExternalLink, Layers, Sparkles } from 'lucide-react';
import type { P0Item } from '../lib/types.ts';
import { entitySentimentClass, GAP_META, SEGMENT_META } from './badges.ts';
import { MarkdownView } from './MarkdownView.tsx';

interface P0CardProps {
  item: P0Item;
  colorScheme: 'cn' | 'us';
  onEntityClick: (query: string) => void;
}

function cleanDisplayMd(s: string): string {
  return s.replace(/\[原文链接\]\([^)]+\)/g, '').replace(/\s*·\s*$/, '').trim();
}

export const P0Card: React.FC<P0CardProps> = React.memo(({ item, colorScheme, onEntityClick }) => {
  const gapMeta = GAP_META[item.gapLevel];
  const borderAccent = item.isReversal
    ? 'border-l-cyan-500 dark:border-l-cyan-400'
    : gapMeta.borderAccent;

  const hasStructuredFields = Boolean(
    item.sourceLine || item.coreFacts || item.domesticCheck || item.directHitsRaw || item.sectorRippleRaw,
  );

  return (
    <article
      className={`rounded-xl border border-slate-200/90 dark:border-slate-800/90 border-l-4 ${borderAccent} bg-white dark:bg-[#0d1526] p-4 sm:p-5 shadow-xs ${gapMeta.cardOpacity}`}
    >
      {/* Top badges & title */}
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

      <h4 className="text-[15.5px] sm:text-base font-bold leading-snug text-slate-900 dark:text-slate-50 mb-2">
        {item.title}
      </h4>

      {/* Primary source & time */}
      {item.sourceLine && (
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-sky-700 dark:text-sky-400 mb-3">
          <span>{cleanDisplayMd(item.sourceLine).replace(/`/g, '')}</span>
          {item.sourceUrl && (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-500/12 border border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/20 transition-colors"
            >
              原文
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Structured 2-column facts + domestic check */}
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
                    <MarkdownView content={item.coreFacts} className="!text-[13.5px] [&>p]:!my-0" />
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

          {/* Two-tier supply-chain mapping */}
          {(item.directHitsRaw || item.sectorRippleRaw) && (
            <div className="rounded-lg bg-sky-50/50 dark:bg-slate-900/85 border border-sky-200/70 dark:border-sky-500/25 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  <Layers className="w-3.5 h-3.5" />
                  产业链多空映射（点击标的追踪历史催化）
                </span>
              </div>

              {item.directHitsRaw && (
                <div>
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    核心直击（原文点名）
                  </div>
                  {item.directEntities.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      {item.directEntities.map((ent, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onEntityClick(ent.query)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium border transition-colors cursor-pointer tabular-nums ${entitySentimentClass(
                            ent.sentiment,
                            colorScheme,
                          )}`}
                          title={`点击查看「${ent.query}」的全部历史催化时间线`}
                        >
                          {ent.sentiment === 'positive' && <span className="font-bold">+</span>}
                          {ent.sentiment === 'negative' && <span className="font-bold">-</span>}
                          <span>{ent.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    <MarkdownView content={item.directHitsRaw} className="!text-xs [&>p]:!my-0" />
                  </div>
                </div>
              )}

              {item.sectorRippleRaw && (
                <div className="pt-2 border-t border-sky-200/60 dark:border-slate-800/90">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    板块扩散（上下游联动）
                  </div>
                  {item.rippleEntities.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      {item.rippleEntities.map((ent, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onEntityClick(ent.query)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium border transition-colors cursor-pointer tabular-nums ${entitySentimentClass(
                            ent.sentiment,
                            colorScheme,
                          )}`}
                          title={`点击查看「${ent.query}」的全部历史催化时间线`}
                        >
                          <span>{ent.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    <MarkdownView content={item.sectorRippleRaw} className="!text-xs [&>p]:!my-0" />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Preserve any extra bullets losslessly */}
          {item.extraLines.length > 0 && (
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800/70">
              <MarkdownView content={item.extraLines.join('\n')} className="!text-xs" />
            </div>
          )}
        </div>
      ) : (
        <MarkdownView content={item.rawMarkdown} />
      )}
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
