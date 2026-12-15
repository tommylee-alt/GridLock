export type BoardThemeId = 'classic' | 'forest' | 'sunset' | 'monochrome';

export interface ThemePreset {
  id: BoardThemeId;
  name: string;
  description: string;
  swatchX: string;
  swatchO: string;
  swatchBoard: string;
  boardFrameClass: string;
  xTextClass: string;
  oTextClass: string;
  xStrokeHex: string;
  oStrokeHex: string;
  xActiveCardClass: string;
  oActiveCardClass: string;
  xWinCellClass: string;
  oWinCellClass: string;
}

export const THEME_PRESETS: Record<BoardThemeId, ThemePreset> = {
  classic: {
    id: 'classic',
    name: 'Tabletop Slate',
    description: 'Vermilion X & Cobalt O on crisp stone',
    swatchX: 'bg-rose-600',
    swatchO: 'bg-sky-600',
    swatchBoard: 'bg-slate-200 dark:bg-slate-800',
    boardFrameClass:
      'bg-slate-200/80 dark:bg-slate-800/80 border-slate-300/70 dark:border-slate-700/70',
    xTextClass: 'text-rose-600 dark:text-rose-400',
    oTextClass: 'text-sky-600 dark:text-sky-400',
    xStrokeHex: '#E11D48',
    oStrokeHex: '#0284C7',
    xActiveCardClass:
      'bg-rose-50/90 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700',
    oActiveCardClass:
      'bg-sky-50/90 dark:bg-sky-950/35 border-sky-300 dark:border-sky-700',
    xWinCellClass:
      'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700',
    oWinCellClass:
      'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700',
  },
  forest: {
    id: 'forest',
    name: 'Emerald Felt',
    description: 'Amber X & Teal O on classic tabletop felt',
    swatchX: 'bg-amber-500',
    swatchO: 'bg-emerald-600',
    swatchBoard: 'bg-emerald-900',
    boardFrameClass:
      'bg-emerald-900/90 dark:bg-emerald-950/95 border-emerald-700/80 dark:border-emerald-800',
    xTextClass: 'text-amber-600 dark:text-amber-400',
    oTextClass: 'text-emerald-600 dark:text-emerald-400',
    xStrokeHex: '#D97706',
    oStrokeHex: '#059669',
    xActiveCardClass:
      'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700',
    oActiveCardClass:
      'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700',
    xWinCellClass:
      'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700',
    oWinCellClass:
      'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700',
  },
  sunset: {
    id: 'sunset',
    name: 'Coral & Indigo',
    description: 'Warm tangerine X & deep indigo O',
    swatchX: 'bg-orange-600',
    swatchO: 'bg-indigo-600',
    swatchBoard: 'bg-stone-200 dark:bg-zinc-800',
    boardFrameClass:
      'bg-stone-200/85 dark:bg-zinc-800/85 border-stone-300/80 dark:border-zinc-700/80',
    xTextClass: 'text-orange-600 dark:text-orange-400',
    oTextClass: 'text-indigo-600 dark:text-indigo-400',
    xStrokeHex: '#EA580C',
    oStrokeHex: '#4F46E5',
    xActiveCardClass:
      'bg-orange-50/90 dark:bg-orange-950/35 border-orange-300 dark:border-orange-700',
    oActiveCardClass:
      'bg-indigo-50/90 dark:bg-indigo-950/35 border-indigo-300 dark:border-indigo-700',
    xWinCellClass:
      'bg-orange-50 dark:bg-orange-950/60 border-orange-300 dark:border-orange-700',
    oWinCellClass:
      'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700',
  },
  monochrome: {
    id: 'monochrome',
    name: 'High-Contrast Ink',
    description: 'Sharp charcoal & steel contrast',
    swatchX: 'bg-slate-900 dark:bg-white',
    swatchO: 'bg-slate-500',
    swatchBoard: 'bg-neutral-200 dark:bg-neutral-800',
    boardFrameClass:
      'bg-neutral-200/90 dark:bg-neutral-800/90 border-neutral-300 dark:border-neutral-700',
    xTextClass: 'text-slate-900 dark:text-white',
    oTextClass: 'text-slate-500 dark:text-slate-400',
    xStrokeHex: '#0F172A',
    oStrokeHex: '#64748B',
    xActiveCardClass:
      'bg-neutral-100 dark:bg-neutral-800/80 border-slate-400 dark:border-slate-500',
    oActiveCardClass:
      'bg-neutral-100 dark:bg-neutral-800/80 border-slate-400 dark:border-slate-500',
    xWinCellClass:
      'bg-neutral-100 dark:bg-neutral-800 border-slate-500 dark:border-slate-400',
    oWinCellClass:
      'bg-neutral-100 dark:bg-neutral-800 border-slate-500 dark:border-slate-400',
  },
};
