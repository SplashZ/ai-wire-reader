import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronRight, Radio, X } from 'lucide-react';
import type { DailyReportSummary } from '../lib/types.ts';
import { MODE_META } from './badges.ts';

interface SidebarProps {
  reports: DailyReportSummary[];
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
  sseStatus: 'live' | 'connecting' | 'static' | 'demo';
  reportsDir: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = React.memo(
  ({
    reports,
    selectedDate,
    onSelectDate,
    sseStatus,
    reportsDir,
    mobileOpen,
    onCloseMobile,
  }) => {
    // Group reports by YYYY-MM; auto-expand the latest 2 months
    const monthGroups = useMemo(() => {
      const map = new Map<string, DailyReportSummary[]>();
      for (const r of reports) {
        const list = map.get(r.month) || [];
        list.push(r);
        map.set(r.month, list);
      }
      return Array.from(map.entries());
    }, [reports]);

    const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});

    const isMonthCollapsed = (month: string, index: number) => {
      if (month in collapsedMonths) return collapsedMonths[month];
      return index >= 2;
    };

    const toggleMonth = (month: string, index: number) => {
      setCollapsedMonths((prev) => ({
        ...prev,
        [month]: !isMonthCollapsed(month, index),
      }));
    };

    const statusBadge = {
      live: {
        dot: 'bg-emerald-500 animate-pulse',
        text: '实时监听 reports/',
        cls: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25',
      },
      connecting: {
        dot: 'bg-amber-500',
        text: '连接监听中…',
        cls: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/25',
      },
      static: {
        dot: 'bg-sky-500',
        text: '静态归档模式',
        cls: 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/25',
      },
      demo: {
        dot: 'bg-violet-500',
        text: '内置演示样本',
        cls: 'text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-500/12 border-violet-200 dark:border-violet-500/30',
      },
    }[sseStatus];

    const body = (
      <div className="flex flex-col h-full bg-white dark:bg-[#0a101e] border-r border-slate-200/90 dark:border-slate-800/90">
        {/* Top live status */}
        <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Calendar className="w-3.5 h-3.5" />
              简报归档 ({reports.length})
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              className="md:hidden p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="关闭侧边栏"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium w-full ${statusBadge.cls}`}
            title={reportsDir || statusBadge.text}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusBadge.dot}`} />
            <Radio className="w-3 h-3 shrink-0 opacity-75" />
            <span className="truncate">{statusBadge.text}</span>
          </div>
          {reportsDir && sseStatus !== 'demo' && (
            <div
              className="mt-1.5 text-[10.5px] font-mono text-slate-400 dark:text-slate-500 truncate"
              title={reportsDir}
            >
              {reportsDir}
            </div>
          )}
        </div>

        {/* Date list grouped by month */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {monthGroups.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
              暂无 Markdown 简报文件
            </div>
          ) : (
            monthGroups.map(([month, items], mIdx) => {
              const collapsed = isMonthCollapsed(month, mIdx);
              return (
                <div key={month}>
                  <button
                    type="button"
                    onClick={() => toggleMonth(month, mIdx)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1">
                      {collapsed ? (
                        <ChevronRight className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      {month}
                    </span>
                    <span className="tabular-nums">{items.length}天</span>
                  </button>

                  {!collapsed && (
                    <div className="mt-1 space-y-1">
                      {items.map((rep) => {
                        const active = rep.date === selectedDate;
                        return (
                          <button
                            key={rep.date}
                            type="button"
                            onClick={() => {
                              onSelectDate(rep.date);
                              onCloseMobile();
                            }}
                            className={`w-full text-left rounded-lg px-2.5 py-2 border transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-50/90 dark:bg-sky-500/14 border-sky-300 dark:border-sky-500/45 shadow-2xs'
                                : 'bg-transparent border-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  active
                                    ? 'text-sky-700 dark:text-sky-300'
                                    : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {rep.date}
                              </span>
                              <div className="flex items-center gap-1">
                                {rep.totalHighGap > 0 && (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums bg-rose-500/15 text-rose-600 dark:text-rose-300"
                                    title="高信息差 P0 数量"
                                  >
                                    🔴 {rep.totalHighGap}
                                  </span>
                                )}
                                {rep.totalP0 > 0 && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                    P0·{rep.totalP0}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {rep.sessions.map((s) => (
                                <span
                                  key={s.id}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${MODE_META[s.mode].badgeClass}`}
                                >
                                  {MODE_META[s.mode].short}
                                </span>
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );

    return (
      <>
        {/* Desktop fixed sidebar */}
        <aside className="hidden md:block w-64 lg:w-72 shrink-0 h-[calc(100vh-3.5rem)] sticky top-14">
          {body}
        </aside>

        {/* Mobile slide-over drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={onCloseMobile}
            />
            <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">{body}</div>
          </div>
        )}
      </>
    );
  },
);

Sidebar.displayName = 'Sidebar';
