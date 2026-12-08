import React from 'react';
import type { MarketPulseGroup } from '../lib/types.ts';
import { MarkdownView } from './MarkdownView.tsx';

interface MarketPulseStripProps {
  heading?: string;
  groups: MarketPulseGroup[];
  notes: string[];
  colorScheme: 'cn' | 'us';
  onTickerClick: (query: string) => void;
}

export const MarketPulseStrip: React.FC<MarketPulseStripProps> = React.memo(
  ({ heading, groups, notes, colorScheme, onTickerClick }) => {
    if (groups.length === 0 && notes.length === 0) return null;

    const getPctClass = (num: number | null, closed?: boolean) => {
      if (closed || num === null) {
        return 'text-slate-400 dark:text-slate-500';
      }
      if (num === 0) return 'text-slate-500 dark:text-slate-400';
      const isUp = num > 0;
      if (colorScheme === 'cn') {
        return isUp
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-emerald-600 dark:text-emerald-400';
      }
      return isUp
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-rose-600 dark:text-rose-400';
    };

    return (
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-[#0d1526]/90 p-3.5 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wide text-slate-600 dark:text-slate-300">
            📈 {heading || '外盘风向标 · Market Pulse'}
          </h3>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {colorScheme === 'cn' ? '红涨绿跌' : '绿涨红跌'} · 点击标的追踪历史催化
          </span>
        </div>

        {groups.length > 0 && (
          <div className="space-y-2">
            {groups.map((grp, gi) => (
              <div key={gi} className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 shrink-0">
                  {grp.group}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {grp.tickers.map((tk, ti) => {
                    const arrow =
                      tk.closed || tk.changeNum === null || tk.changeNum === 0
                        ? ''
                        : tk.changeNum > 0
                          ? '▲ '
                          : '▼ ';
                    const searchKey = tk.symbol || tk.label.replace(/[（(][^）)]*[）)]/g, '').trim();
                    const showClosedBadgeBefore =
                      tk.closed && grp.closedNote && (ti === 0 || !grp.tickers[ti - 1].closed);
                    return (
                      <React.Fragment key={ti}>
                        {showClosedBadgeBefore && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100/90 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700/60">
                            {grp.closedNote}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onTickerClick(searchKey)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/70 hover:border-sky-400/60 dark:hover:border-sky-500/60 transition-colors text-xs cursor-pointer"
                          title={`搜索「${searchKey}」的历史催化时间线`}
                        >
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {tk.label}
                          </span>
                          {tk.price && (
                            <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {tk.price}
                            </span>
                          )}
                          <span className={`font-mono font-bold tabular-nums ${getPctClass(tk.changeNum, tk.closed)}`}>
                            {arrow}
                            {tk.changePct}
                          </span>
                          {tk.detail && !tk.closed && (
                            <span className="text-[10.5px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {tk.detail}
                            </span>
                          )}
                        </button>
                      </React.Fragment>
                    );
                  })}
                  {grp.extraTexts &&
                    grp.extraTexts.map((txt, ei) => (
                      <span
                        key={`extra-${ei}`}
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs text-slate-600 dark:text-slate-300 bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800"
                      >
                        <MarkdownView content={txt} className="!text-xs [&>p]:!my-0" />
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {notes.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-300">
            <MarkdownView content={notes.join('\n\n')} className="!text-xs [&>p]:!my-1" />
          </div>
        )}
      </section>
    );
  },
);

MarketPulseStrip.displayName = 'MarketPulseStrip';
