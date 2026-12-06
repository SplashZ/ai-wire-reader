import { searchReports } from './parser.ts';
import type {
  AiSegment,
  DailyReport,
  GapLevel,
  ReportsListResponse,
  SearchResponse,
  SessionMode,
} from './types.ts';

interface StaticBundle {
  meta: ReportsListResponse['meta'];
  reports: DailyReport[];
}

export interface SwitchDirResult {
  ok: boolean;
  data?: ReportsListResponse & { resolvedNote?: string };
  error?: string;
}

export interface FsDirEntry {
  name: string;
  path: string;
  mdCount: number;
  hasReportsSub: boolean;
}

export interface FsListResponse {
  current: string;
  parent: string | null;
  currentMdCount: number;
  quickPaths: Array<{ label: string; path: string }>;
  entries: FsDirEntry[];
  error?: string;
}

let cachedStaticBundle: StaticBundle | null = null;
let staticChecked = false;

async function tryLoadStaticBundle(): Promise<StaticBundle | null> {
  if (staticChecked) return cachedStaticBundle;
  staticChecked = true;
  try {
    const res = await fetch('/static-reports.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    cachedStaticBundle = (await res.json()) as StaticBundle;
    return cachedStaticBundle;
  } catch {
    return null;
  }
}

export async function fetchReportsList(): Promise<ReportsListResponse> {
  try {
    const res = await fetch('/api/reports', { cache: 'no-store' });
    if (res.ok) {
      return (await res.json()) as ReportsListResponse;
    }
  } catch {
    // Fallback to static bundle when hosted as pure static build
  }

  const bundle = await tryLoadStaticBundle();
  if (bundle) {
    return {
      meta: bundle.meta,
      reports: bundle.reports.map((r) => ({
        date: r.date,
        month: r.month,
        sessions: r.sessions,
        totalP0: r.totalP0,
        totalHighGap: r.totalHighGap,
        totalReversals: r.totalReversals,
        updatedAtMs: r.updatedAtMs,
      })),
    };
  }

  return {
    meta: {
      reportsDir: '',
      dirExists: false,
      isStaticMode: false,
      totalReports: 0,
      lastScanAt: new Date().toISOString(),
    },
    reports: [],
  };
}

export async function fetchReportDetail(date: string): Promise<DailyReport | null> {
  try {
    const res = await fetch(`/api/reports/${encodeURIComponent(date)}`, { cache: 'no-store' });
    if (res.ok) {
      return (await res.json()) as DailyReport;
    }
  } catch {
    // Fallback to static bundle
  }

  const bundle = await tryLoadStaticBundle();
  if (bundle) {
    return bundle.reports.find((r) => r.date === date) ?? null;
  }
  return null;
}

export async function fetchSearch(params: {
  q?: string;
  mode?: SessionMode | 'all';
  segment?: AiSegment | 'all';
  gap?: GapLevel | 'all';
  onlyReversal?: boolean;
}): Promise<SearchResponse> {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.mode && params.mode !== 'all') qs.set('mode', params.mode);
  if (params.segment && params.segment !== 'all') qs.set('segment', params.segment);
  if (params.gap && params.gap !== 'all') qs.set('gap', params.gap);
  if (params.onlyReversal) qs.set('reversal', '1');

  try {
    const res = await fetch(`/api/search?${qs.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      return (await res.json()) as SearchResponse;
    }
  } catch {
    // Fallback to static bundle
  }

  const bundle = await tryLoadStaticBundle();
  if (bundle) {
    const hits = searchReports(bundle.reports, params);
    return { query: params.q || '', total: hits.length, hits };
  }
  return { query: params.q || '', total: 0, hits: [] };
}

export async function fetchFsList(dir?: string): Promise<FsListResponse> {
  const qs = dir ? `?dir=${encodeURIComponent(dir)}` : '';
  const res = await fetch(`/api/fs/list${qs}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('读取本地目录失败');
  }
  return (await res.json()) as FsListResponse;
}

export async function updateReportsDir(reportsDir: string): Promise<SwitchDirResult> {
  try {
    const res = await fetch('/api/config/reports-dir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportsDir }),
    });
    const data = (await res.json()) as ReportsListResponse & { resolvedNote?: string; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || '加载目录失败' };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: '无法连接本地服务，请确认 ai-wire-reader 正在运行' };
  }
}
