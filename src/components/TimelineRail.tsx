import React, { useEffect, useRef } from 'react';
import {
  ArrowUp,
  Clock,
  GitBranch,
  PanelRightClose,
  Pin,
  RefreshCw,
  X,
} from 'lucide-react';
import type { BriefingSession, GapLevel, SessionMode } from '../lib/types.ts';
import { MODE_META } from './badges.ts';

interface TimelineRailProps {
  sessions: BriefingSession[];
  activeAnchorId: string | null;
  onJump: (anchorId: string) => void;
  desktopOpen: boolean;
  onToggleDesktop: () => void;
  mobileOpen: boolean;
  onOpenMobile: () => void;
  onCloseMobile: () => void;
}

const SESSION_DOT_CLASS: Record<SessionMode, string> = {
  premarket: 'bg-blue-500 ring-blue-500/25',
  midday: 'bg-amber-500 ring-amber-500/25',
  postmarket: 'bg-violet-500 ring-violet-500/25',
  offmarket: 'bg-emerald-500 ring-emerald-500/25',
  other: 'bg-slate-400 ring-slate-400/25',
};

const GAP_DOT_CLASS: Record<GapLevel, string> = {
  high: 'bg-rose-500',
  crowded: 'bg-orange-500',
  partial: 'bg-amber-400',
  priced_in: 'bg-emerald-500',
  unknown: 'bg-slate-400',
};

const GAP_TIME_BADGE_CLASS: Record<GapLevel, string> = {
  high: 'text-rose-600 dark:text-rose-300 bg-rose-500/10 border-rose-500/25',
  crowded: 'text-orange-600 dark:text-orange-300 bg-orange-500/10 border-orange-500/25',
  partial: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25',
  priced_in: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
  unknown: 'text-slate-600 dark:text-slate-300 bg-slate-500/10 border-slate-500/20',
};

export const TimelineRail: React.FC<TimelineRailProps> = React.memo(
  ({
    sessions,
    activeAnchorId,
    onJump,
    desktopOpen,
    onToggleDesktop,
    mobileOpen,
    onOpenMobile,
    onCloseMobile,
  }) => {
    const railScrollRef = useRef<HTMLDivElement | null>(null);
    const activeItemRef = useRef<HTMLButtonElement | null>(null);

    const totalP0 = sessions.reduce((acc, s) => acc + s.p0Items.length, 0);

    // Scroll ONLY the rail's internal container (never the main window) to keep the active node visible
    useEffect(() => {
      const container = railScrollRef.current;
      const item = activeItemRef.current;
      if (!container || !item) return;

      const cRect = container.getBoundingClientRect();
      const iRect = item.getBoundingClientRect();
      const padding = 36;

      if (iRect.top < cRect.top + padding) {
        container.scrollTo({
          top: container.scrollTop - (cRect.top + padding - iRect.top),
          behavior: 'smooth',
        });
      } else if (iRect.bottom > cRect.bottom - padding) {
        container.scrollTo({
          top: container.scrollTop + (iRect.bottom - (cRect.bottom - padding)),
          behavior: 'smooth',
        });
      }
    }, [activeAnchorId]);

    if (sessions.length === 0) return null;

    const handleJumpClick = (anchorId: string) => {
      onJump(anchorId);
      onCloseMobile();
    };

    const railContent = (isDrawer: boolean) => (
      <div className="flex flex-col h-full bg-white/80 dark:bg-[#0a1120]/90 backdrop-blur-md border-l border-slate-200/90 dark:border-slate-800/90">
        {/* Header */}
        <div className="px-3.5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-cyan-500/20 to-sky-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wide text-slate-800 dark:text-slate-100 truncate">
                时间轴速览
              </div>
              <div className="text-[10.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {sessions.length} 时段 · {totalP0} 条核心 P0
              </div>
            </div>
          </div>

          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
              aria-label="关闭时间轴"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleDesktop}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              title="收起时间轴 (快捷键 T)"
              aria-label="收起时间轴"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Timeline Spine Body */}
        <div ref={isDrawer ? undefined : railScrollRef} className="flex-1 overflow-y-auto px-3 py-3.5">
          <div className="relative pl-4 space-y-5">
            {/* Continuous vertical timeline spine */}
            <div
              aria-hidden="true"
              className="absolute left-[7px] top-2 bottom-2 w-px bg-gradient-to-b from-cyan-500/55 via-slate-300/80 to-slate-200/30 dark:from-cyan-400/50 dark:via-slate-700/80 dark:to-slate-800/20"
            />

            {sessions.map((sess) => {
              const sessionAnchor = `anchor-session-${sess.id}`;
              const p1Anchor = `anchor-p1-${sess.id}`;
              const threadAnchor = `anchor-thread-${sess.id}`;
              const isSessActive = activeAnchorId === sessionAnchor;
              const modeMeta = MODE_META[sess.mode];

              return (
                <div key={sess.id} className="space-y-2">
                  {/* Session Milestone Node */}
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[14px] top-1.5 w-3 h-3 rounded-full ring-4 transition-transform ${
                        SESSION_DOT_CLASS[sess.mode]
                      } ${isSessActive ? 'scale-115 shadow-sm shadow-cyan-400/60' : ''}`}
                    />
                    <button
                      ref={isSessActive ? activeItemRef : undefined}
                      type="button"
                      onClick={() => handleJumpClick(sessionAnchor)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                        isSessActive
                          ? 'bg-sky-50/95 dark:bg-cyan-500/14 border-sky-300/90 dark:border-cyan-500/40 shadow-xs'
                          : 'bg-slate-50/75 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800/80 hover:border-sky-300/80 dark:hover:border-cyan-500/35 hover:bg-white dark:hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {sess.time && (
                            <span className="font-mono text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">
                              {sess.time}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold border ${modeMeta.badgeClass}`}
                          >
                            {sess.modeLabel || modeMeta.label}
                          </span>
                        </div>
                        {sess.p0Items.length > 0 && (
                          <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                            P0·{sess.p0Items.length}
                          </span>
                        )}
                      </div>
                    </button>
                  </div>

                  {/* P0 Message Nodes */}
                  {sess.p0Items.length > 0 && (
                    <div className="space-y-1.5">
                      {sess.p0Items.map((p0, idx) => {
                        const p0Anchor = `anchor-p0-${p0.id}`;
                        const isActive = activeAnchorId === p0Anchor;
                        const dotColor = p0.isReversal
                          ? 'bg-cyan-400'
                          : GAP_DOT_CLASS[p0.gapLevel];

                        return (
                          <div key={p0.id} className="relative">
                            {/* Node dot on spine */}
                            <span
                              aria-hidden="true"
                              className={`absolute -left-[12px] top-2.5 w-2 h-2 rounded-full transition-all ${dotColor} ${
                                isActive
                                  ? 'scale-125 ring-4 ring-cyan-400/30 shadow-sm shadow-cyan-400/80'
                                  : 'ring-2 ring-white dark:ring-[#0a1120]'
                              }`}
                            />
                            <button
                              ref={isActive ? activeItemRef : undefined}
                              type="button"
                              onClick={() => handleJumpClick(p0Anchor)}
                              title={p0.title}
                              className={`group w-full text-left px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-sky-50/95 dark:bg-cyan-500/12 border-sky-300/90 dark:border-cyan-500/40 shadow-xs'
                                  : 'border-transparent hover:border-slate-200/90 dark:hover:border-slate-800 hover:bg-slate-50/90 dark:hover:bg-slate-900/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5 mb-0.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded border font-mono text-[10px] font-semibold tabular-nums ${
                                    GAP_TIME_BADGE_CLASS[p0.gapLevel]
                                  }`}
                                >
                                  {p0.primaryTime || `P0 #${idx + 1}`}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                                  {p0.isReversal && (
                                    <RefreshCw className="w-2.5 h-2.5 text-cyan-500 dark:text-cyan-400" />
                                  )}
                                  <span>#{idx + 1}</span>
                                </span>
                              </div>
                              <p
                                className={`text-[11.5px] leading-snug line-clamp-2 transition-colors ${
                                  isActive
                                    ? 'font-semibold text-slate-900 dark:text-slate-50'
                                    : 'text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-slate-100'
                                }`}
                              >
                                {p0.title}
                              </p>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick P1 & Threading Section Chips */}
                  {(sess.p1Items.length > 0 || sess.threadMarkdown) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 pl-0.5">
                      {sess.p1Items.length > 0 && (
                        <button
                          ref={activeAnchorId === p1Anchor ? activeItemRef : undefined}
                          type="button"
                          onClick={() => handleJumpClick(p1Anchor)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium border transition-colors cursor-pointer ${
                            activeAnchorId === p1Anchor
                              ? 'bg-sky-500/15 border-sky-400/50 text-sky-700 dark:text-sky-200'
                              : 'bg-slate-50/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <Pin className="w-2.5 h-2.5" />
                          <span>P1 · {sess.p1Items.length}</span>
                        </button>
                      )}
                      {sess.threadMarkdown && (
                        <button
                          ref={activeAnchorId === threadAnchor ? activeItemRef : undefined}
                          type="button"
                          onClick={() => handleJumpClick(threadAnchor)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium border transition-colors cursor-pointer ${
                            activeAnchorId === threadAnchor
                              ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-700 dark:text-cyan-200'
                              : 'bg-slate-50/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:border-cyan-400/40'
                          }`}
                        >
                          <GitBranch className="w-2.5 h-2.5" />
                          <span>主线串联</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer quick top jump */}
        <div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              onCloseMobile();
            }}
            className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-cyan-300 transition-colors cursor-pointer font-medium"
          >
            <ArrowUp className="w-3 h-3" />
            回到顶部
          </button>
          <span className="hidden xl:inline font-mono text-[10px]">
            <kbd className="px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              T
            </kbd>{' '}
            显隐
          </span>
        </div>
      </div>
    );

    return (
      <>
        {/* Desktop right sticky rail (xl+) */}
        {desktopOpen && (
          <aside className="hidden xl:block w-64 2xl:w-72 shrink-0 h-[calc(100vh-3.5rem)] sticky top-14">
            {railContent(false)}
          </aside>
        )}

        {/* Floating quick-open pill for < xl screens (or when desktop rail is collapsed) */}
        <button
          type="button"
          onClick={desktopOpen ? onOpenMobile : onToggleDesktop}
          className={`${
            desktopOpen ? 'xl:hidden' : ''
          } fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-cyan-500/35 bg-white/90 dark:bg-[#0d1526]/92 backdrop-blur-md shadow-lg shadow-slate-900/15 dark:shadow-black/45 text-xs font-bold text-slate-800 dark:text-cyan-200 hover:border-cyan-400 hover:scale-[1.02] transition-all cursor-pointer`}
          title="打开时间轴快速定位 (快捷键 T)"
        >
          <Clock className="w-3.5 h-3.5 text-cyan-500" />
          <span>时间轴</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
            {totalP0}
          </span>
        </button>

        {/* Mobile / tablet slide-over drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
              onClick={onCloseMobile}
            />
            <div className="relative w-80 max-w-[88vw] h-full shadow-2xl">
              {railContent(true)}
            </div>
          </div>
        )}
      </>
    );
  },
);

TimelineRail.displayName = 'TimelineRail';
