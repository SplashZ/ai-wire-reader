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
