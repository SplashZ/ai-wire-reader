import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BellRing,
  FolderOpen,
  Keyboard,
  Menu,
  Moon,
  Search,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { fetchReportDetail, fetchReportsList, fetchSearch } from './lib/api.ts';
import type {
  AiSegment,
  DailyReport,
  DailyReportSummary,
  GapLevel,
  ReportsListResponse,
  ReportsMeta,
  SearchHit,
  SessionMode,
} from './lib/types.ts';
import { MODE_META } from './components/badges.ts';
import { DirPickerModal, DirPickerPanel } from './components/DirPicker.tsx';
import { SearchTimeline } from './components/SearchTimeline.tsx';
import { SessionView } from './components/SessionView.tsx';
import { Sidebar } from './components/Sidebar.tsx';

interface UrlState {
  date: string | null;
  session: string | null;
  q: string;
  mode: SessionMode | 'all';
  seg: AiSegment | 'all';
  gap: GapLevel | 'all';
  rev: boolean;
  view: 'card' | 'markdown';
}

function readUrlState(): UrlState {
  const sp = new URLSearchParams(window.location.search);
  return {
    date: sp.get('date'),
    session: sp.get('session'),
    q: sp.get('q') || '',
    mode: (sp.get('mode') as SessionMode | 'all') || 'all',
    seg: (sp.get('seg') as AiSegment | 'all') || 'all',
    gap: (sp.get('gap') as GapLevel | 'all') || 'all',
    rev: sp.get('rev') === '1',
    view: sp.get('view') === 'md' ? 'markdown' : 'card',
  };
}

function writeUrlState(state: UrlState, push = false): void {
  const sp = new URLSearchParams();
  if (state.date) sp.set('date', state.date);
  if (state.session) sp.set('session', state.session);
  if (state.q.trim()) sp.set('q', state.q.trim());
  if (state.mode !== 'all') sp.set('mode', state.mode);
  if (state.seg !== 'all') sp.set('seg', state.seg);
  if (state.gap !== 'all') sp.set('gap', state.gap);
  if (state.rev) sp.set('rev', '1');
  if (state.view === 'markdown') sp.set('view', 'md');
  const qs = sp.toString();
  const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  if (nextUrl === `${window.location.pathname}${window.location.search}`) return;
  if (push) window.history.pushState(null, '', nextUrl);
  else window.history.replaceState(null, '', nextUrl);
}

export default function App() {
  const initial = useMemo(() => readUrlState(), []);

  // Theme & Market Color Scheme
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('ai-wire-theme');
    return saved ? saved === 'dark' : true;
  });
  const [colorScheme, setColorScheme] = useState<'cn' | 'us'>(() => {
    const saved = localStorage.getItem('ai-wire-color-scheme');
    return saved === 'us' ? 'us' : 'cn';
  });

  // Data state
  const [meta, setMeta] = useState<ReportsMeta | null>(null);
  const [reports, setReports] = useState<DailyReportSummary[]>([]);
  const [listLoaded, setListLoaded] = useState<boolean>(false);

  // Navigation & filter state
  const [selectedDate, setSelectedDate] = useState<string | null>(initial.date);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(initial.session);
  const [activeReport, setActiveReport] = useState<DailyReport | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'card' | 'markdown'>(initial.view);

  // Search & multi-dim filters
  const [queryInput, setQueryInput] = useState<string>(initial.q);
  const [debouncedQuery, setDebouncedQuery] = useState<string>(initial.q);
  const [modeFilter, setModeFilter] = useState<SessionMode | 'all'>(initial.mode);
  const [segFilter, setSegFilter] = useState<AiSegment | 'all'>(initial.seg);
  const [gapFilter, setGapFilter] = useState<GapLevel | 'all'>(initial.gap);
  const [onlyReversal, setOnlyReversal] = useState<boolean>(initial.rev);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);

  // Live updates & UI overlays
  const [sseStatus, setSseStatus] = useState<'live' | 'connecting' | 'static'>('connecting');
  const [liveToast, setLiveToast] = useState<{ date: string; message: string; jumpable: boolean } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [dirModalOpen, setDirModalOpen] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const selectedDateRef = useRef<string | null>(selectedDate);
  selectedDateRef.current = selectedDate;

  const isSearchActive = Boolean(
    debouncedQuery.trim() ||
      modeFilter !== 'all' ||
      segFilter !== 'all' ||
      gapFilter !== 'all' ||
      onlyReversal,
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('ai-wire-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('ai-wire-color-scheme', colorScheme);
  }, [colorScheme]);

  // 150ms debounce on search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(queryInput), 150);
    return () => clearTimeout(t);
  }, [queryInput]);

  // Sync URL state
  useEffect(() => {
    writeUrlState(
      {
        date: selectedDate,
        session: selectedSessionId,
        q: debouncedQuery,
        mode: modeFilter,
        seg: segFilter,
        gap: gapFilter,
        rev: onlyReversal,
        view: viewMode,
      },
      false,
    );
  }, [selectedDate, selectedSessionId, debouncedQuery, modeFilter, segFilter, gapFilter, onlyReversal, viewMode]);

  // Support browser Back / Forward
  useEffect(() => {
    const onPop = () => {
      const s = readUrlState();
      setSelectedDate(s.date);
      setSelectedSessionId(s.session);
      setQueryInput(s.q);
      setDebouncedQuery(s.q);
      setModeFilter(s.mode);
      setSegFilter(s.seg);
      setGapFilter(s.gap);
      setOnlyReversal(s.rev);
      setViewMode(s.view);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadList = useCallback(async () => {
    const res = await fetchReportsList();
    setMeta(res.meta);
    setReports(res.reports);
    setListLoaded(true);
    if (res.meta.isStaticMode) {
      setSseStatus('static');
    }
    return res;
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!listLoaded) return;
    if (reports.length === 0) {
      setActiveReport(null);
      setSelectedDate(null);
      return;
    }
    if (!selectedDate || !reports.some((r) => r.date === selectedDate)) {
      setSelectedDate(reports[0].date);
    }
  }, [listLoaded, reports, selectedDate]);

  const loadDetail = useCallback(async (date: string, silent = false) => {
    if (!silent) setDetailLoading(true);
    const rep = await fetchReportDetail(date);
    setActiveReport(rep);
    if (!silent) setDetailLoading(false);
  }, []);

  useEffect(() => {
    if (selectedDate) {
      loadDetail(selectedDate);
    }
  }, [selectedDate, loadDetail]);

  useEffect(() => {
    if (!activeReport) return;
    if (activeReport.parsedSessions.length === 0) {
      setSelectedSessionId(null);
      return;
    }
    const exists = activeReport.parsedSessions.some((s) => s.id === selectedSessionId);
    if (!exists) {
      const latest = activeReport.parsedSessions[activeReport.parsedSessions.length - 1];
      setSelectedSessionId(latest.id);
    }
  }, [activeReport, selectedSessionId]);

  // Subscribe to SSE live updates
  useEffect(() => {
    if (meta?.isStaticMode) {
      setSseStatus('static');
      return;
    }
    if (!listLoaded) return;

    const es = new EventSource('/api/events');
    es.addEventListener('connected', () => setSseStatus('live'));
    es.addEventListener('delta', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          type: 'updated' | 'deleted' | 'rescan';
          date?: string;
        };
        loadList();
        if (payload.type === 'updated' && payload.date) {
          if (payload.date === selectedDateRef.current) {
            loadDetail(payload.date, true);
            setLiveToast({
              date: payload.date,
              message: `${payload.date} 简报已原地同步更新`,
              jumpable: false,
            });
            setTimeout(() => setLiveToast((prev) => (prev && !prev.jumpable ? null : prev)), 4000);
          } else {
            setLiveToast({
              date: payload.date,
              message: `检测到 ${payload.date} 新简报已生成`,
              jumpable: true,
            });
          }
        } else if (payload.type === 'rescan') {
          if (selectedDateRef.current) loadDetail(selectedDateRef.current, true);
        }
      } catch {
        // ignore malformed SSE event
      }
    });
    es.onerror = () => {
      setSseStatus('connecting');
    };
    return () => es.close();
  }, [meta?.isStaticMode, listLoaded, loadList, loadDetail]);

  // Execute cross-day search
  useEffect(() => {
    if (!isSearchActive) {
      setSearchHits([]);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setSearchLoading(true);
      const res = await fetchSearch({
        q: debouncedQuery,
        mode: modeFilter,
        segment: segFilter,
        gap: gapFilter,
        onlyReversal,
      });
      if (!cancelled) {
        setSearchHits(res.hits);
        setSearchLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [isSearchActive, debouncedQuery, modeFilter, segFilter, gapFilter, onlyReversal, reports]);

  const clearFilters = useCallback(() => {
    setQueryInput('');
    setDebouncedQuery('');
    setModeFilter('all');
    setSegFilter('all');
    setGapFilter('all');
    setOnlyReversal(false);
  }, []);

  const handleDirLoaded = useCallback(
    (res: ReportsListResponse & { resolvedNote?: string }) => {
      clearFilters();
      setMeta(res.meta);
      setReports(res.reports);
      setLiveToast(null);
      if (res.reports.length > 0) {
        const nextDate = res.reports[0].date;
        setSelectedDate(nextDate);
        setSelectedSessionId(null);
        loadDetail(nextDate);
      } else {
        setSelectedDate(null);
        setActiveReport(null);
      }
    },
    [clearFilters, loadDetail],
  );

  const handleEntityClick = useCallback(
    (entityQuery: string) => {
      writeUrlState(
        {
          date: selectedDate,
          session: selectedSessionId,
          q: entityQuery,
          mode: 'all',
          seg: 'all',
          gap: 'all',
          rev: false,
          view: viewMode,
        },
        true,
      );
      setModeFilter('all');
      setSegFilter('all');
      setGapFilter('all');
      setOnlyReversal(false);
      setQueryInput(entityQuery);
      setDebouncedQuery(entityQuery);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [selectedDate, selectedSessionId, viewMode],
  );

  const handleJumpToHit = useCallback(
    (date: string, sessionId: string) => {
      writeUrlState(
        {
          date,
          session: sessionId,
          q: '',
          mode: 'all',
          seg: 'all',
          gap: 'all',
          rev: false,
          view: viewMode,
        },
        true,
      );
      clearFilters();
      setSelectedDate(date);
      setSelectedSessionId(sessionId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearFilters, viewMode],
  );

  // Power keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === 'Escape') {
        if (dirModalOpen) {
          setDirModalOpen(false);
          return;
        }
        if (showShortcuts) {
          setShowShortcuts(false);
          return;
        }
        if (inInput) {
          (target as HTMLElement).blur();
        }
        if (isSearchActive || queryInput) {
          clearFilters();
        }
        return;
      }

      if (inInput || dirModalOpen) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key.toLowerCase() === 'm') {
        setViewMode((v) => (v === 'card' ? 'markdown' : 'card'));
        return;
      }

      if (!isSearchActive && reports.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const idx = reports.findIndex((r) => r.date === selectedDate);
        if (idx >= 0) {
          const nextIdx =
            e.key === 'ArrowDown'
              ? Math.min(reports.length - 1, idx + 1)
              : Math.max(0, idx - 1);
          setSelectedDate(reports[nextIdx].date);
        }
        return;
      }

      if (!isSearchActive && activeReport && ['1', '2', '3', '4'].includes(e.key)) {
        const sIdx = Number(e.key) - 1;
        const targetSess = activeReport.parsedSessions[sIdx];
        if (targetSess) setSelectedSessionId(targetSess.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSearchActive, queryInput, clearFilters, reports, selectedDate, activeReport, showShortcuts, dirModalOpen]);

  const activeSession = useMemo(() => {
    if (!activeReport || activeReport.parsedSessions.length === 0) return null;
    return (
      activeReport.parsedSessions.find((s) => s.id === selectedSessionId) ||
      activeReport.parsedSessions[activeReport.parsedSessions.length - 1]
    );
  }, [activeReport, selectedSessionId]);

  const canSwitchDir = !meta?.isStaticMode;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top sticky header */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-[#090f1d]/90 backdrop-blur-md">
        <div className="h-full px-3 sm:px-5 flex items-center justify-between gap-3">
          {/* Left brand + mobile drawer toggle */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="打开日期导航"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="flex items-center gap-2 cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 via-blue-500 to-rose-500 flex items-center justify-center shadow-sm">
                <Zap className="w-4 h-4 text-white fill-white" />
              </span>
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white">
                ai-wire <span className="font-semibold text-cyan-600 dark:text-cyan-400">reader</span>
              </span>
            </button>
          </div>

          {/* Center global search bar */}
          <div className="flex-1 max-w-xl relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="搜索关键词、公司或股票代码（如 寒武纪 / 688256 / NVDA）..."
              className="w-full h-9 pl-9 pr-16 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-900/90 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {queryInput && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput('');
                    setDebouncedQuery('');
                  }}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="清空搜索"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400">
                Ctrl+K
              </kbd>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {canSwitchDir && (
              <button
                type="button"
                onClick={() => setDirModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-sky-300/80 dark:border-sky-500/40 bg-sky-50/80 dark:bg-sky-500/12 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/20 text-xs font-semibold transition-colors cursor-pointer"
                title="加载或切换本地 reports 目录"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">加载目录</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setColorScheme((c) => (c === 'cn' ? 'us' : 'cn'))}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              title="切换行情涨跌色习惯（A股红涨绿跌 / 美港股绿涨红跌）"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">
                {colorScheme === 'cn' ? (
                  <span>
                    <span className="text-rose-500">红涨</span>
                    <span className="text-emerald-500">绿跌</span>
                  </span>
                ) : (
                  <span>
                    <span className="text-emerald-500">绿涨</span>
                    <span className="text-rose-500">红跌</span>
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowShortcuts((v) => !v)}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
              title="快捷键说明"
            >
              <Keyboard className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
              title={darkMode ? '切换明亮模式' : '切换暗黑模式'}
              aria-label="切换主题"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex-1 flex">
        <Sidebar
          reports={reports}
          selectedDate={selectedDate}
          onSelectDate={(d) => {
            clearFilters();
            setSelectedDate(d);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          sseStatus={sseStatus}
          reportsDir={meta?.reportsDir || ''}
          canSwitchDir={canSwitchDir}
          onOpenDirPicker={() => setDirModalOpen(true)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 min-w-0">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
            {/* Non-intrusive SSE Live Update Banner */}
            {liveToast && (
              <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/12 px-3.5 py-2 flex items-center justify-between gap-3 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                <span className="inline-flex items-center gap-2">
                  <BellRing className="w-3.5 h-3.5 text-emerald-500" />
                  {liveToast.message}
                </span>
                <div className="flex items-center gap-2">
                  {liveToast.jumpable && (
                    <button
                      type="button"
                      onClick={() => {
                        clearFilters();
                        setSelectedDate(liveToast.date);
                        setLiveToast(null);
                      }}
                      className="px-2.5 py-0.5 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-500 cursor-pointer"
                    >
                      点击跳转
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLiveToast(null)}
                    className="text-emerald-600 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Compact Multi-Dim Filter Bar */}
            {reports.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value as SessionMode | 'all')}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  <option value="all">全部时段</option>
                  <option value="premarket">盘前</option>
                  <option value="midday">午盘休市</option>
                  <option value="postmarket">盘后</option>
                  <option value="offmarket">休市前瞻</option>
                </select>

                <select
                  value={segFilter}
                  onChange={(e) => setSegFilter(e.target.value as AiSegment | 'all')}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  <option value="all">全部环节</option>
                  <option value="upstream">上游算力</option>
                  <option value="midstream">中游模型</option>
                  <option value="downstream">下游应用</option>
                </select>

                <select
                  value={gapFilter}
                  onChange={(e) => setGapFilter(e.target.value as GapLevel | 'all')}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  <option value="all">全部信息差</option>
                  <option value="high">🔴 高信息差 / 仍有信息差</option>
                  <option value="crowded">🟠 假期已热议·防兑现</option>
                  <option value="partial">🟡 部分扩散</option>
                  <option value="priced_in">🟢 已充分发酵</option>
                </select>

                <button
                  type="button"
                  onClick={() => setOnlyReversal((v) => !v)}
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border font-semibold transition-colors cursor-pointer ${
                    onlyReversal
                      ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-700 dark:text-cyan-200'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  仅看辟谣/反转
                </button>

                {isSearchActive && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="h-8 px-2.5 rounded-lg text-slate-500 hover:text-rose-500 font-medium cursor-pointer"
                  >
                    重置筛选
                  </button>
                )}
              </div>
            )}

            {/* Main Content: Entrance Dir Loader vs Search Timeline vs Report Reader */}
            {reports.length === 0 && listLoaded ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] p-6 sm:p-8 max-w-2xl mx-auto mt-6 shadow-xs space-y-5">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center shrink-0">
                    <FolderOpen className="w-5 h-5 text-sky-500" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      加载 ai-wire 的 reports 目录
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      选择一个存放 <code className="font-mono text-xs">YYYY-MM-DD.md</code> 的目录，即可实时渲染并开启监听。
                    </p>
                  </div>
                </div>

                {canSwitchDir ? (
                  <DirPickerPanel
                    currentDir={meta?.reportsDir || ''}
                    dirExists={Boolean(meta?.dirExists)}
                    onLoaded={handleDirLoaded}
                  />
                ) : (
                  <p className="text-xs text-slate-400">
                    当前为静态归档模式，且未打包任何简报文件。请在本地运行 <code className="font-mono">npm run build:static</code> 重新构建。
                  </p>
                )}
              </div>
            ) : isSearchActive ? (
              <SearchTimeline
                query={debouncedQuery.trim()}
                hits={searchHits}
                loading={searchLoading}
                onJumpToHit={handleJumpToHit}
                onEntityClick={handleEntityClick}
                onClear={clearFilters}
              />
            ) : detailLoading ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] p-8 text-center text-sm text-slate-400">
                正在加载 {selectedDate} 简报…
              </div>
            ) : activeReport && activeSession ? (
              <div className="space-y-4">
                {activeReport.parsedSessions.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {activeReport.parsedSessions.map((sess, idx) => {
                      const isCur = sess.id === activeSession.id;
                      const m = MODE_META[sess.mode];
                      return (
                        <button
                          key={sess.id}
                          type="button"
                          onClick={() => setSelectedSessionId(sess.id)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                            isCur
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/50 shadow-xs'
                              : 'bg-white dark:bg-[#0d1526] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <span className="font-mono text-[10px] opacity-60">{idx + 1}</span>
                          <span>{m.label}</span>
                          {sess.time && (
                            <span className="font-mono tabular-nums text-[11px] opacity-75">
                              {sess.time}
                            </span>
                          )}
                          {sess.p0Items.length > 0 && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-rose-500/15 text-rose-500 dark:text-rose-300">
                              P0·{sess.p0Items.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <SessionView
                  session={activeSession}
                  viewMode={viewMode}
                  onToggleViewMode={setViewMode}
                  colorScheme={colorScheme}
                  onEntityClick={handleEntityClick}
                />
              </div>
            ) : null}
          </div>
        </main>
      </div>

      {/* Directory Picker Modal */}
      <DirPickerModal
        open={dirModalOpen}
        currentDir={meta?.reportsDir || ''}
        dirExists={Boolean(meta?.dirExists)}
        onClose={() => setDirModalOpen(false)}
        onLoaded={handleDirLoaded}
      />

      {/* Keyboard shortcuts modal */}
      {showShortcuts && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">交易员快捷键</h3>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {[
                ['Ctrl+K 或 /', '聚焦全局搜索 / 查个股时间线'],
                ['↑ / ↓', '切换上一个 / 下一个日期'],
                ['1 – 4', '切换当日盘前 / 午盘 / 盘后 / 休市时段'],
                ['M', '切换 语义卡片视图 / 原味 Markdown'],
                ['Esc', '清空搜索与筛选并返回当前简报'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/80 last:border-0">
                  <span>{desc}</span>
                  <kbd className="px-2 py-0.5 rounded font-mono text-[11px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
