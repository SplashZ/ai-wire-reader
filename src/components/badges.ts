import type { AiSegment, GapLevel, SessionMode } from '../lib/types.ts';

export const MODE_META: Record<
  SessionMode,
  { label: string; short: string; badgeClass: string }
> = {
  premarket: {
    label: '盘前',
    short: '盘前',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  },
  midday: {
    label: '午盘休市',
    short: '午盘',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
  postmarket: {
    label: '盘后',
    short: '盘后',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  offmarket: {
    label: '休市前瞻',
    short: '休市',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  },
  other: {
    label: '简报',
    short: '简报',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export const SEGMENT_META: Record<
  AiSegment,
  { label: string; badgeClass: string }
> = {
  upstream: {
    label: '上游算力',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200/90 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  },
  midstream: {
    label: '中游模型',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200/90 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
  },
  downstream: {
    label: '下游应用',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200/90 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  general: {
    label: 'AI综合',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export const GAP_META: Record<
  GapLevel,
  { label: string; dotClass: string; badgeClass: string; borderAccent: string; cardOpacity: string }
> = {
  high: {
    label: '高信息差',
    dotClass: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-500/18 dark:text-rose-200 dark:border-rose-500/45',
    borderAccent: 'border-l-rose-500',
    cardOpacity: 'opacity-100',
  },
  crowded: {
    label: '假期已热议·防兑现',
    dotClass: 'bg-amber-500',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/18 dark:text-amber-200 dark:border-amber-500/45',
    borderAccent: 'border-l-amber-500',
    cardOpacity: 'opacity-100',
  },
  partial: {
    label: '部分扩散',
    dotClass: 'bg-yellow-500',
    badgeClass:
      'bg-yellow-50 text-yellow-800 border-yellow-300 dark:bg-yellow-500/15 dark:text-yellow-200 dark:border-yellow-500/35',
    borderAccent: 'border-l-yellow-500/80',
    cardOpacity: 'opacity-100',
  },
  priced_in: {
    label: '已充分发酵',
    dotClass: 'bg-emerald-500/70',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/90 dark:text-slate-400 dark:border-slate-700',
    borderAccent: 'border-l-slate-300 dark:border-l-slate-700',
    cardOpacity: 'opacity-85 hover:opacity-100 transition-opacity',
  },
  unknown: {
    label: '',
    dotClass: 'bg-slate-400',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    borderAccent: 'border-l-sky-500/70',
    cardOpacity: 'opacity-100',
  },
};

export function entitySentimentClass(
  sentiment: 'positive' | 'negative' | 'neutral',
  colorScheme: 'cn' | 'us',
): string {
  if (sentiment === 'neutral') {
    return 'bg-slate-100/90 text-slate-700 border-slate-200/90 hover:border-sky-400 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700/80 dark:hover:border-sky-500';
  }
  const warmUp = (sentiment === 'positive' && colorScheme === 'cn') || (sentiment === 'negative' && colorScheme === 'us');
  if (warmUp) {
    return 'bg-rose-50/90 text-rose-700 border-rose-200 hover:border-rose-400 dark:bg-rose-500/12 dark:text-rose-200 dark:border-rose-500/35 dark:hover:border-rose-400';
  }
  return 'bg-emerald-50/90 text-emerald-700 border-emerald-200 hover:border-emerald-400 dark:bg-emerald-500/12 dark:text-emerald-200 dark:border-emerald-500/35 dark:hover:border-emerald-400';
}
