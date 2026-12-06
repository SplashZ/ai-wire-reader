import React, { useEffect, useState } from 'react';
import { CheckCircle2, FolderOpen, FolderSearch, History, Loader2, X } from 'lucide-react';
import { pickLocalDirectory, updateReportsDir } from '../lib/api.ts';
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
  const [picking, setPicking] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [recentDirs, setRecentDirs] = useState<string[]>(() => loadRecentDirs());

  useEffect(() => {
    if (currentDir) setInputPath(currentDir);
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

  const handleNativeBrowse = async () => {
    setError('');
    setNotice('');
    setPicking(true);
    const res = await pickLocalDirectory();
    setPicking(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (!res.canceled && res.path) {
      setInputPath(res.path);
      await applyDirectory(res.path);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applyDirectory(inputPath);
  };

  return (
    <div className="space-y-4 text-left">
      {/* Primary CTA: Native folder picker + direct path input */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={handleNativeBrowse}
          disabled={picking || loading}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-all cursor-pointer shrink-0"
        >
          {picking ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderSearch className="w-4 h-4" />}
          {picking ? '等待系统选择…' : '选择本地文件夹…'}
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
            disabled={loading || picking}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            加载目录
          </button>
        </form>
      </div>

      {/* Inline feedback */}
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

      {/* Current directory status */}
      {!compact && (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-600 dark:text-slate-300">当前监听路径：</span>
            <code className="font-mono text-[11.5px] text-sky-700 dark:text-sky-300 break-all">
              {currentDir || '未设置'}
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
          <p className="text-[11.5px] text-slate-400 dark:text-slate-500">
            提示：可直接选择 <code className="font-mono">reports/</code> 目录，或选择包含 <code className="font-mono">reports/</code> 的 <code className="font-mono">ai-wire</code> 项目根目录（将自动识别子目录并记住路径，严格只读绝不修改原文件）。
          </p>
        </div>
      )}

      {/* Recently used directories */}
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
                disabled={loading || picking}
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
