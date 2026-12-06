import React from 'react';
import {
  Activity,
  Compass,
  FileCode2,
  GitBranch,
  Info,
  LayoutGrid,
  Zap,
} from 'lucide-react';
import type { BriefingSession } from '../lib/types.ts';
import { MODE_META, SEGMENT_META } from './badges.ts';
import { MarkdownView } from './MarkdownView.tsx';
import { MarketPulseStrip } from './MarketPulseStrip.tsx';
import { EmptyP0Banner, P0Card } from './P0Card.tsx';

interface SessionViewProps {
  session: BriefingSession;
  viewMode: 'card' | 'markdown';
  onToggleViewMode: (mode: 'card' | 'markdown') => void;
  colorScheme: 'cn' | 'us';
  onEntityClick: (query: string) => void;
}

export const SessionView: React.FC<SessionViewProps> = React.memo(
  ({ session, viewMode, onToggleViewMode, colorScheme, onEntityClick }) => {
    const modeMeta = MODE_META[session.mode];

    return (
      <div className="space-y-4">
        {/* Session Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/90 dark:border-slate-800/90">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${modeMeta.badgeClass}`}
            >
              {modeMeta.label}
            </span>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              {session.heading}
            </h2>
            {session.time && (
              <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                {session.date} {session.time} BJT
              </span>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/90 p-0.5">
            <button
              type="button"
              onClick={() => onToggleViewMode('card')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'card'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              title="语义投研卡片视图 (快捷键 M)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              卡片视图
            </button>
            <button
              type="button"
              onClick={() => onToggleViewMode('markdown')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'markdown'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              title="原味 Markdown 视图 (快捷键 M)"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              原味 MD
            </button>
          </div>
        </div>

        {viewMode === 'markdown' ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] p-5 sm:p-6 shadow-xs">
            <MarkdownView content={session.rawMarkdown} />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Level 1: Instant Anchor Banners */}
            {session.banners.map((b, idx) => {
              if (b.kind === 'auto_expand') {
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-sky-300/80 dark:border-sky-500/35 bg-sky-50/80 dark:bg-sky-500/10 px-4 py-2.5 flex items-start gap-2.5 text-xs sm:text-[13px] text-sky-900 dark:text-sky-200"
                  >
                    <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                    <MarkdownView content={b.bodyMarkdown} className="!text-[13px] [&>p]:!my-0" />
                  </div>
                );
              }
              if (b.kind === 'verdict') {
                const hasHigh = /【有】|HIGH-GAP/i.test(b.bodyMarkdown);
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border-l-4 px-4 py-3 flex items-start gap-3 ${
                      hasHigh
                        ? 'border border-rose-300 dark:border-rose-500/45 border-l-rose-500 bg-gradient-to-r from-rose-50 to-amber-50/50 dark:from-rose-500/15 dark:to-amber-500/8'
                        : 'border border-emerald-300 dark:border-emerald-500/35 border-l-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10'
                    }`}
                  >
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold text-white shrink-0 mt-0.5 ${
                        hasHigh ? 'bg-rose-500' : 'bg-emerald-600'
                      }`}
                    >
                      <Zap className="w-3 h-3 fill-white" />
                      开盘结论
                    </span>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                      <MarkdownView content={b.bodyMarkdown} className="!text-sm [&>p]:!my-0" />
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-indigo-200/90 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/60 dark:from-indigo-500/12 dark:via-[#0d1526] dark:to-sky-500/8 p-4"
                >
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 mb-2">
                    <Compass className="w-4 h-4" />
                    {b.title}
                  </div>
                  <MarkdownView content={b.bodyMarkdown} className="!text-[13.5px]" />
                </div>
              );
            })}

            {/* Level 1b: Market Pulse Strip */}
            <MarketPulseStrip
              groups={session.marketPulseGroups}
              colorScheme={colorScheme}
              onTickerClick={onEntityClick}
            />

            {/* Level 2: P0 Catalysts */}
            {(session.p0Items.length > 0 || session.p0EmptyNote) && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    🔥 P0 重大突发 / 辟谣与多源实锤 ({session.p0Items.length})
                  </h3>
                </div>
                {session.p0Items.length > 0 ? (
                  <div className="space-y-3">
                    {session.p0Items.map((p0) => (
                      <P0Card
                        key={p0.id}
                        item={p0}
                        colorScheme={colorScheme}
                        onEntityClick={onEntityClick}
                      />
                    ))}
                  </div>
                ) : (
                  session.p0EmptyNote && <EmptyP0Banner note={session.p0EmptyNote} />
                )}
              </section>
            )}

            {/* Level 3: Compact P1 Watchlist */}
            {session.p1Items.length > 0 && (
              <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0d1526]/95 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    📌 P1 重点跟踪 ({session.p1Items.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {session.p1Items.map((p1) => (
                    <div
                      key={p1.id}
                      className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <span
                        className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 w-fit ${SEGMENT_META[p1.segment].badgeClass}`}
                      >
                        {SEGMENT_META[p1.segment].label}
                      </span>
                      <div className="flex-1 text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed">
                        <MarkdownView content={p1.text} className="!text-[13px] [&>p]:!my-0" />
                        {p1.entities.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {p1.entities.map((ent, ei) => (
                              <button
                                key={ei}
                                type="button"
                                onClick={() => onEntityClick(ent.query)}
                                className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-300 border border-slate-200/80 dark:border-slate-700 cursor-pointer"
                              >
                                {ent.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Mainline Threading */}
            {session.threadMarkdown && (
              <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0d1526] p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400 mb-2">
                  <GitBranch className="w-3.5 h-3.5" />
                  主线演进串联
                </div>
                <MarkdownView content={session.threadMarkdown} className="!text-[13.5px]" />
              </section>
            )}

            {/* Lossless Fallback Blocks (Guarantees 0 dropped text) */}
            {session.fallbackBlocks.length > 0 && (
              <section className="space-y-3">
                {session.fallbackBlocks.map((fb) => (
                  <div
                    key={fb.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0d1526]/80 p-4"
                  >
                    <MarkdownView content={fb.markdown} />
                  </div>
                ))}
              </section>
            )}

            {/* Muted Telemetry Footer */}
            {session.telemetryLines.length > 0 && (
              <footer className="rounded-lg border border-slate-200/70 dark:border-slate-800/70 bg-slate-100/70 dark:bg-slate-900/60 px-3.5 py-2.5 flex items-start gap-2 text-[11.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <Activity className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                <div className="space-y-1">
                  {session.telemetryLines.map((line, i) => (
                    <div key={i}>{line.replace(/`/g, '')}</div>
                  ))}
                </div>
              </footer>
            )}
          </div>
        )}
      </div>
    );
  },
);

SessionView.displayName = 'SessionView';
