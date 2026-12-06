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
  Sparkles,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { fetchReportDetail, fetchReportsList, fetchSearch } from './lib/api.ts';
import { buildDemoReports } from './lib/demoData.ts';
import { searchReports } from './lib/parser.ts';
import type {
  AiSegment,
  DailyReport,
  DailyReportSummary,
  GapLevel,
  ReportsMeta,
  SearchHit,
  SessionMode,
} from './lib/types.ts';
import { MODE_META } from './components/badges.ts';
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
  const [realReports, setRealReports] = useState<DailyReportSummary[]>([]);
  const [useDemo, setUseDemo] = useState<boolean>(false);
  const [listLoaded, setListLoaded] = useState<boolean>(false);

  const demoReports = useMemo(() => buildDemoReports(), []);
  const demoSummaries = useMemo<DailyReportSummary[]>(
    () =>
      demoReports.map((r) => ({
        date: r.date,
        month: r.month,
        sessions: r.sessions,
        totalP0: r.totalP0,
        totalHighGap: r.totalHighGap,
        totalReversals: r.totalReversals,
        updatedAtMs: r.updatedAtMs,
      })),
    [demoReports],
  );

  const reports = useDemo ? demoSummaries : realReports;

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
  const [sseStatus, setSseStatus] = useState<'live' | 'connecting' | 'static' | 'demo'>('connecting');
  const [liveToast, setLiveToast] = useState<{ date: string; message: string; jumpable: boolean } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const selectedDateRef = useRef<string | null>(selectedDate);
  selectedDateRef.current = selectedDate;
  const useDemoRef = useRef<boolean>(useDemo);
  useDemoRef.current = useDemo;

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

  // Sync URL state (replaceState on typing/minor toggles)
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

  // Load report list
  const loadList = useCallback(async () => {
    const res = await fetchReportsList();
    setMeta(res.meta);
    setRealReports(res.reports);
    setListLoaded(true);
    if (res.meta.isStaticMode) {
      setSseStatus('static');
    }
    return res;
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Pick default date once reports load
  useEffect(() => {
    if (reports.length === 0) {
      if (!useDemo) setActiveReport(null);
      return;
    }
    if (!selectedDate || !reports.some((r) => r.date === selectedDate)) {
      setSelectedDate(reports[0].date);
    }
  }, [reports, selectedDate, useDemo]);

  // Load detail for selectedDate
  const loadDetail = useCallback(
    async (date: string, silent = false) => {
      if (useDemo) {
        const found = demoReports.find((r) => r.date === date) ?? null;
        setActiveReport(found);
        return;
      }
      if (!silent) setDetailLoading(true);
      const rep = await fetchReportDetail(date);
      setActiveReport(rep);
      if (!silent) setDetailLoading(false);
    },
    [useDemo, demoReports],
  );

  useEffect(() => {
    if (selectedDate) {
      loadDetail(selectedDate);
    }
  }, [selectedDate, loadDetail]);

  // Keep selectedSessionId valid for the loaded report (default to latest session of the day)
  useEffect(() => {
    if (!activeReport || activeReport.parsedSessions.length === 0) {
      setSelectedSessionId(null);
      return;
    }
    const exists = activeReport.parsedSessions.some((s) => s.id === selectedSessionId);
    if (!exists) {
      const latest = activeReport.parsedSessions[activeReport.parsedSessions.length - 1];
      setSelectedSessionId(latest.id);
    }
  }, [activeReport, selectedSessionId]);

  // Subscribe to SSE live updates when not in static mode
  useEffect(() => {
    if (meta?.isStaticMode) {
      setSseStatus('static');
      return;
    }
    if (useDemo) {
      setSseStatus('demo');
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
        if (useDemoRef.current) return;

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
  }, [meta?.isStaticMode, useDemo, listLoaded, loadList, loadDetail]);

  // Execute cross-day search when active
  useEffect(() => {
    if (!isSearchActive) {
      setSearchHits([]);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setSearchLoading(true);
      if (useDemo) {
        const hits = searchReports(demoReports, {
          q: debouncedQuery,
          mode: modeFilter,
          segment: segFilter,
          gap: gapFilter,
          onlyReversal,
        });
        if (!cancelled) {
          setSearchHits(hits);
          setSearchLoading(false);
        }
        return;
      }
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
  }, [isSearchActive, debouncedQuery, modeFilter, segFilter, gapFilter, onlyReversal, useDemo, demoReports, realReports]);

  const clearFilters = useCallback(() => {
    setQueryInput('');
    setDebouncedQuery('');
    setModeFilter('all');
    setSegFilter('all');
    setGapFilter('all');
    setOnlyReversal(false);
  }, []);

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

      if (inInput) return;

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
  }, [isSearchActive, queryInput, clearFilters, reports, selectedDate, activeReport, showShortcuts]);

  const activeSession = useMemo(() => {
    if (!activeReport || activeReport.parsedSessions.length === 0) return null;
    return (
      activeReport.parsedSessions.find((s) => s.id === selectedSessionId) ||
      activeReport.parsedSessions[activeReport.parsedSessions.length - 1]
    );
  }, [activeReport, selectedSessionId]);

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
            <button
              type="button"
              onClick={() => setUseDemo((v) => !v)}
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                useDemo
                  ? 'bg-violet-50 dark:bg-violet-500/15 border-violet-300 dark:border-violet-500/40 text-violet-700 dark:text-violet-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
              title="切换内置演示数据 / 本地真实 reports 目录"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {useDemo ? '退出示例' : '示例'}
            </button>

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
          sseStatus={useDemo ? 'demo' : sseStatus}
          reportsDir={meta?.reportsDir || ''}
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
                {/* Mode filter */}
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

                {/* Segment filter */}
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

                {/* Info-gap filter */}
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

                {/* Reversal quick pill */}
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

            {/* Main Content: Search Timeline vs Report Reader vs Empty Onboarding */}
            {reports.length === 0 && listLoaded ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] p-8 sm:p-10 text-center max-w-2xl mx-auto mt-6 shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center mx-auto mb-4">
                  <FolderOpen className="w-6 h-6 text-sky-500" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                  暂未在监听目录中发现简报文件
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                  当前只读监听目录：
                  <code className="mx-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs text-sky-600 dark:text-sky-300">
                    {meta?.reportsDir || '未配置'}
                  </code>
                  <br />
                  只要你在 <code className="font-mono text-xs">ai-wire</code> 中跑一次「盘前 / 午盘 / 盘后 / 休市」，生成 <code className="font-mono text-xs">reports/YYYY-MM-DD.md</code> 后本页面会自动热刷新展示。
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setUseDemo(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-sm font-semibold hover:opacity-95 shadow-sm cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    加载内置演示简报先体验
                  </button>
                </div>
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
                {/* Session switcher tabs for the selected date */}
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
