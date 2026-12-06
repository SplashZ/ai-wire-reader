import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { parseDailyReport, searchReports } from '../src/lib/parser.ts';
import type {
  AiSegment,
  DailyReport,
  DailyReportSummary,
  GapLevel,
  ReportsListResponse,
  SearchResponse,
  SessionMode,
} from '../src/lib/types.ts';

interface CacheEntry {
  mtimeMs: number;
  size: number;
  report: DailyReport;
}

export interface WatchDeltaEvent {
  type: 'updated' | 'deleted' | 'rescan';
  date?: string;
  summary?: DailyReportSummary;
  timestamp: string;
}

const DATE_MD_RE = /^(\d{4}-\d{2}-\d{2})\.md$/;

export class ReportsStore extends EventEmitter {
  public reportsDir: string;
  private cache = new Map<string, CacheEntry>();
  private dirWatcher: fs.FSWatcher | null = null;
  private parentWatcher: fs.FSWatcher | null = null;
  private parentPollTimer: ReturnType<typeof setInterval> | null = null;
  private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastScanAt = new Date().toISOString();
  private closed = false;

  constructor(reportsDir: string) {
    super();
    this.reportsDir = reportsDir.trim() ? path.resolve(reportsDir) : '';
    this.fullScan();
  }

  public setReportsDir(nextDir: string): void {
    const resolved = nextDir.trim() ? path.resolve(nextDir) : '';
    this.stopWatchers();
    this.cache.clear();
    this.reportsDir = resolved;
    this.fullScan();
    if (!this.closed && this.reportsDir) {
      this.startWatching();
    }
    this.emit('delta', {
      type: 'rescan',
      timestamp: new Date().toISOString(),
    } satisfies WatchDeltaEvent);
  }

  private stopWatchers(): void {
    this.dirWatcher?.close();
    this.dirWatcher = null;
    this.parentWatcher?.close();
    this.parentWatcher = null;
    if (this.parentPollTimer) {
      clearInterval(this.parentPollTimer);
      this.parentPollTimer = null;
    }
    for (const t of this.debounceTimers.values()) clearTimeout(t);
    this.debounceTimers.clear();
  }

  public startWatching(): void {
    if (this.closed || !this.reportsDir) return;
    if (fs.existsSync(this.reportsDir)) {
      this.attachDirWatcher();
    } else {
      this.watchForDirCreation();
    }
  }

  public close(): void {
    this.closed = true;
    this.stopWatchers();
  }

  private watchForDirCreation(): void {
    const parent = path.dirname(this.reportsDir);
    const targetBase = path.basename(this.reportsDir).toLowerCase();
    const checkNow = () => {
      if (this.closed) return;
      if (fs.existsSync(this.reportsDir)) {
        this.parentWatcher?.close();
        this.parentWatcher = null;
        if (this.parentPollTimer) {
          clearInterval(this.parentPollTimer);
          this.parentPollTimer = null;
        }
        this.fullScan();
        this.attachDirWatcher();
        this.emit('delta', {
          type: 'rescan',
          timestamp: new Date().toISOString(),
        } satisfies WatchDeltaEvent);
      }
    };

    if (fs.existsSync(parent)) {
      try {
        this.parentWatcher = fs.watch(parent, (_event, fname) => {
          if (!fname || fname.toLowerCase() === targetBase) {
            setTimeout(checkNow, 250);
          }
        });
        this.parentWatcher.on('error', () => {
          this.parentWatcher?.close();
          this.parentWatcher = null;
        });
      } catch {
        // fall through to timer poll
      }
    }
    if (!this.parentPollTimer) {
      this.parentPollTimer = setInterval(checkNow, 5000);
    }
  }

  private attachDirWatcher(): void {
    if (this.dirWatcher || this.closed) return;
    try {
      this.dirWatcher = fs.watch(this.reportsDir, (_eventType, filename) => {
        if (!filename) {
          this.scheduleFileSync('__ALL__');
          return;
        }
        if (DATE_MD_RE.test(filename)) {
          this.scheduleFileSync(filename);
        }
      });
      this.dirWatcher.on('error', () => {
        this.dirWatcher?.close();
        this.dirWatcher = null;
        if (!this.closed) this.watchForDirCreation();
      });
    } catch {
      this.watchForDirCreation();
    }
  }

  private scheduleFileSync(filename: string): void {
    const prev = this.debounceTimers.get(filename);
    if (prev) clearTimeout(prev);
    // 300ms trailing debounce protects against duplicate Windows NTFS events and half-flushed writes
    const timer = setTimeout(() => {
      this.debounceTimers.delete(filename);
      if (filename === '__ALL__') {
        this.fullScan();
        this.emit('delta', {
          type: 'rescan',
          timestamp: new Date().toISOString(),
        } satisfies WatchDeltaEvent);
      } else {
        this.syncSingleFile(filename, true);
      }
    }, 300);
    this.debounceTimers.set(filename, timer);
  }

  public fullScan(): void {
    this.lastScanAt = new Date().toISOString();
    if (!this.reportsDir || !fs.existsSync(this.reportsDir)) {
      this.cache.clear();
      return;
    }

    let entries: string[] = [];
    try {
      entries = fs.readdirSync(this.reportsDir);
    } catch {
      return;
    }

    const validFiles = new Set<string>();
    for (const fname of entries) {
      if (!DATE_MD_RE.test(fname)) continue;
      validFiles.add(fname);
      this.syncSingleFile(fname, false);
    }

    // Remove deleted files from cache
    for (const date of Array.from(this.cache.keys())) {
      if (!validFiles.has(`${date}.md`)) {
        this.cache.delete(date);
      }
    }
  }

  private syncSingleFile(filename: string, emitDelta: boolean, retry = 0): void {
    const match = filename.match(DATE_MD_RE);
    if (!match) return;
    const date = match[1];
    const fullPath = path.join(this.reportsDir, filename);

    if (!fs.existsSync(fullPath)) {
      if (this.cache.delete(date) && emitDelta) {
        this.lastScanAt = new Date().toISOString();
        this.emit('delta', {
          type: 'deleted',
          date,
          timestamp: this.lastScanAt,
        } satisfies WatchDeltaEvent);
      }
      return;
    }

    try {
      const stat = fs.statSync(fullPath);
      const cached = this.cache.get(date);
      if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
        return;
      }
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const report = parseDailyReport(date, raw, stat.mtimeMs);
      this.cache.set(date, { mtimeMs: stat.mtimeMs, size: stat.size, report });
      this.lastScanAt = new Date().toISOString();
      if (emitDelta) {
        this.emit('delta', {
          type: 'updated',
          date,
          summary: this.toSummary(report),
          timestamp: this.lastScanAt,
        } satisfies WatchDeltaEvent);
      }
    } catch {
      if (retry < 2 && !this.closed) {
        setTimeout(() => this.syncSingleFile(filename, emitDelta, retry + 1), 250);
      }
    }
  }

  private toSummary(r: DailyReport): DailyReportSummary {
    return {
      date: r.date,
      month: r.month,
      sessions: r.sessions,
      totalP0: r.totalP0,
      totalHighGap: r.totalHighGap,
      totalReversals: r.totalReversals,
      updatedAtMs: r.updatedAtMs,
    };
  }

  private getSortedReports(): DailyReport[] {
    return Array.from(this.cache.values())
      .map((c) => c.report)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  public getListResponse(): ReportsListResponse {
    const reports = this.getSortedReports().map((r) => this.toSummary(r));
    return {
      meta: {
        reportsDir: this.reportsDir,
        dirExists: Boolean(this.reportsDir && fs.existsSync(this.reportsDir)),
        isStaticMode: false,
        totalReports: reports.length,
        lastScanAt: this.lastScanAt,
      },
      reports,
    };
  }

  public getReport(date: string): DailyReport | null {
    return this.cache.get(date)?.report ?? null;
  }

  public getAllFullReports(): DailyReport[] {
    return this.getSortedReports();
  }

  public search(params: {
    q?: string;
    mode?: SessionMode | 'all';
    segment?: AiSegment | 'all';
    gap?: GapLevel | 'all';
    onlyReversal?: boolean;
  }): SearchResponse {
    const hits = searchReports(this.getSortedReports(), params);
    return {
      query: params.q || '',
      total: hits.length,
      hits,
    };
  }
}
