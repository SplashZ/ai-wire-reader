import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderSearch,
  HardDrive,
  History,
  Loader2,
  X,
} from 'lucide-react';
import { fetchFsList, updateReportsDir, type FsListResponse } from '../lib/api.ts';
import type { ReportsListResponse } from '../lib/types.ts';

const RECENT_DIRS_KEY = 'ai-wire-recent-dirs';

function loadRecentDirs(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_DIRS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

function saveRecentDir(dir: string): string[] {
  const prev = loadRecentDirs().filter((d) => d.toLowerCase() !== dir.toLowerCase());
  const next = [dir, ...prev].slice(0, 5);
  try {
    localStorage.setItem(RECENT_DIRS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota error
  }
  return next;
}

interface FolderBrowserOverlayProps {
  open: boolean;
  initialDir?: string;
  onClose: () => void;
  onSelect: (path: string) => void;
}

const FolderBrowserOverlay: React.FC<FolderBrowserOverlayProps> = ({
  open,
  initialDir,
  onClose,
  onSelect,
}) => {
  const [data, setData] = useState<FsListResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>('');

  const browse = useCallback(async (dir?: string) => {
    setLoading(true);
    setErr('');
    try {
      const res = await fetchFsList(dir);
      setData(res);
      if (res.error) setErr(res.error);
    } catch (e) {
      setErr(e instanceof Error ? e.message : '读取目录失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      browse(initialDir || undefined);
    }
  }, [open, initialDir, browse]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#0d1526] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderSearch className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              浏览本地文件夹
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick-jump + current path bar */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 space-y-2.5">
          {data && data.quickPaths.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {data.quickPaths.map((qp) => (
                <button
                  key={qp.path}
                  type="button"
                  onClick={() => browse(qp.path)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:border-sky-400 dark:hover:border-sky-500/60 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <HardDrive className="w-3 h-3 text-sky-500" />
                  {qp.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!data?.parent || loading}
              onClick={() => data?.parent && browse(data.parent)}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
              title="返回上一级目录"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              上级
            </button>
            <div className="flex-1 h-8 px-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 flex items-center font-mono text-xs text-slate-700 dark:text-slate-200 overflow-x-auto whitespace-nowrap">
              {data?.current || '我的电脑（选择磁盘）'}
            </div>
          </div>
        </div>

        {/* Directory list */}
        <div className="flex-1 overflow-y-auto p-2.5 min-h-[260px]">
          {loading ? (
            <div className="h-48 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
              读取目录中…
            </div>
          ) : err ? (
            <div className="p-4 text-xs text-rose-500">{err}</div>
          ) : data && data.entries.length === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-xs text-slate-400 dark:text-slate-500">
              <FolderOpen className="w-7 h-7 mb-2 opacity-50" />
              <span>当前目录没有子文件夹</span>
              {data.currentMdCount > 0 && (
                <span className="mt-1 text-emerald-500 font-semibold">
                  当前目录已包含 {data.currentMdCount} 份简报，直接点右下角确认即可
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              {data?.entries.map((entry) => (
                <button
                  key={entry.path}
                  type="button"
                  onClick={() => browse(entry.path)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-100/90 dark:hover:bg-slate-800/70 text-left transition-colors cursor-pointer group"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {entry.mdCount > 0 ? (
                      <FolderOpen className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : entry.hasReportsSub ? (
                      <Folder className="w-4 h-4 text-sky-500 shrink-0" />
                    ) : (
                      <Folder className="w-4 h-4 text-slate-400 group-hover:text-sky-400 shrink-0" />
                    )}
                    <span className="text-xs sm:text-[13px] font-medium text-slate-800 dark:text-slate-100 truncate">
                      {entry.name}
                    </span>
                  </span>

                  <span className="flex items-center gap-1.5 shrink-0">
                    {entry.mdCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        含 {entry.mdCount} 份简报
                      </span>
                    )}
                    {entry.mdCount === 0 && entry.hasReportsSub && (
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                        含 reports/
                      </span>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 opacity-60 group-hover:opacity-100" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer confirm */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {data?.current ? (
              data.currentMdCount > 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  ✓ 当前目录包含 {data.currentMdCount} 份简报
                </span>
              ) : (
                <span>可选择此目录开始监听（若含 reports/ 子目录将自动定位）</span>
              )
            ) : (
              <span>请先点选一个磁盘进入目录</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!data?.current}
              onClick={() => {
                if (data?.current) {
                  onSelect(data.current);
                  onClose();
                }
              }}
              className="px-4 h-8 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-40 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              选择此目录并加载
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface DirPickerPanelProps {
  currentDir: string;
  dirExists: boolean;
  onLoaded: (res: ReportsListResponse & { resolvedNote?: string }) => void;
  compact?: boolean;
}

export const DirPickerPanel: React.FC<DirPickerPanelProps> = ({
  currentDir,
  dirExists,
  onLoaded,
  compact = false,
}) => {
  const [inputPath, setInputPath] = useState<string>(currentDir);
  const [browserOpen, setBrowserOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [recentDirs, setRecentDirs] = useState<string[]>(() => loadRecentDirs());

  useEffect(() => {
    setInputPath(currentDir);
  }, [currentDir]);

  const applyDirectory = async (targetPath: string) => {
    const trimmed = targetPath.trim();
    if (!trimmed) {
      setError('请先选择或输入 reports 目录路径');
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    const res = await updateReportsDir(trimmed);
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.error || '加载目录失败');
      return;
    }
    const finalDir = res.data.meta.reportsDir || trimmed;
    setInputPath(finalDir);
    setRecentDirs(saveRecentDir(finalDir));
    if (res.data.resolvedNote) {
      setNotice(res.data.resolvedNote);
    } else if (res.data.reports.length === 0) {
      setNotice('目录已挂载并开启实时监听，等待 ai-wire 写入首份 YYYY-MM-DD.md 简报。');
    }
    onLoaded(res.data);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applyDirectory(inputPath);
  };

  return (
    <div className="space-y-4 text-left">
      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={() => {
            setError('');
            setBrowserOpen(true);
          }}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-all cursor-pointer shrink-0"
        >
          <FolderSearch className="w-4 h-4" />
          选择本地文件夹…
        </button>

        <form onSubmit={handleSubmit} className="flex-1 flex gap-2">
          <input
            type="text"
            value={inputPath}
            onChange={(e) => {
              setInputPath(e.target.value);
              if (error) setError('');
            }}
            placeholder="或直接粘贴路径，例如 D:\Workspace\ai-wire\reports"
            className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50 dark:bg-slate-900/90 font-mono text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            加载目录
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/12 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {!compact && (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          {currentDir ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-600 dark:text-slate-300">当前监听路径：</span>
              <code className="font-mono text-[11.5px] text-sky-700 dark:text-sky-300 break-all">
                {currentDir}
              </code>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  dirExists
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                }`}
              >
                {dirExists ? '目录存在 · 暂无 .md 简报' : '目录尚未创建'}
              </span>
            </div>
          ) : null}
          <p className="text-[11.5px] text-slate-400 dark:text-slate-500">
            提示：可直接选择或输入 <code className="font-mono">reports/</code> 目录（或包含 <code className="font-mono">reports/</code> 的项目根目录），加载后将自动记住并开启只读实时监听。
          </p>
        </div>
      )}

      {recentDirs.length > 0 && (
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            <History className="w-3 h-3" />
            最近加载的目录
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recentDirs.map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => applyDirectory(dir)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-sky-400 dark:hover:border-sky-500/60 font-mono text-[11px] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer max-w-full"
                title={dir}
              >
                <FolderOpen className="w-3 h-3 text-sky-500 shrink-0" />
                <span className="truncate max-w-[360px]">{dir}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <FolderBrowserOverlay
        open={browserOpen}
        initialDir={inputPath || currentDir}
        onClose={() => setBrowserOpen(false)}
        onSelect={(picked) => {
          setInputPath(picked);
          applyDirectory(picked);
        }}
      />
    </div>
  );
};

interface DirPickerModalProps {
  open: boolean;
  currentDir: string;
  dirExists: boolean;
  onClose: () => void;
  onLoaded: (res: ReportsListResponse & { resolvedNote?: string }) => void;
}

export const DirPickerModal: React.FC<DirPickerModalProps> = ({
  open,
  currentDir,
  dirExists,
  onClose,
  onLoaded,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              加载 / 切换 reports 目录
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <DirPickerPanel
          currentDir={currentDir}
          dirExists={dirExists}
          onLoaded={(res) => {
            onLoaded(res);
            if (res.reports.length > 0) {
              onClose();
            }
          }}
        />
      </div>
    </div>
  );
};
