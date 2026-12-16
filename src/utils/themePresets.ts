import type {
  BoardThemeId,
  BuiltInThemeId,
  RemoteThemeColors,
  RemoteThemesConfig,
} from '../types/game';

export type {BoardThemeId, BuiltInThemeId};

export interface ThemePreset {
  id: BoardThemeId;
  name: string;
  description: string;
  active: boolean;
  featured: boolean;
  badge?: string;
  gradient?: string;
  customColors?: RemoteThemeColors;
  swatchX: string;
  swatchO: string;
  swatchBoard: string;
  swatchCell: string;
  swatchBoardHex: string;
  swatchCellHex: string;
  pageBgClass: string;
  headerClass: string;
  surfaceCardClass: string;
  boardFrameClass: string;
  cellIdleClass: string;
  cellHoverClass: string;
  lastMoveRingClass: string;
  accentButtonClass: string;
  xTextClass: string;
  oTextClass: string;
  xStrokeHex: string;
  oStrokeHex: string;
  xActiveCardClass: string;
  oActiveCardClass: string;
  xWinCellClass: string;
  oWinCellClass: string;
}

export const THEME_PRESETS: Record<BuiltInThemeId, ThemePreset> = {
  classic: {
    id: 'classic',
    name: 'Tabletop Slate',
    description: 'Vermilion X & Cobalt O on gallery stone',
    active: true,
    featured: false,
    swatchX: 'bg-rose-600',
    swatchO: 'bg-sky-600',
    swatchBoard: 'bg-slate-200 dark:bg-slate-800',
    swatchCell: 'bg-white dark:bg-slate-900',
    swatchBoardHex: '#E2E8F0',
    swatchCellHex: '#FFFFFF',
    pageBgClass: 'bg-[#F4F5F7] dark:bg-[#090E1A]',
    headerClass:
      'bg-white/88 dark:bg-slate-900/88 border-slate-200/80 dark:border-slate-800/80',
    surfaceCardClass:
      'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800',
    boardFrameClass:
      'bg-slate-200/90 dark:bg-slate-800/90 border-slate-300/80 dark:border-slate-700/80 shadow-sm',
    cellIdleClass:
      'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700/80',
    cellHoverClass: 'hover:bg-slate-50 dark:hover:bg-slate-800/90',
    lastMoveRingClass: 'ring-2 ring-slate-400/75 dark:ring-slate-500/75',
    accentButtonClass:
      'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
    xTextClass: 'text-rose-600 dark:text-rose-400',
    oTextClass: 'text-sky-600 dark:text-sky-400',
    xStrokeHex: '#E11D48',
    oStrokeHex: '#0284C7',
    xActiveCardClass:
      'bg-rose-50/95 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700',
    oActiveCardClass:
      'bg-sky-50/95 dark:bg-sky-950/35 border-sky-300 dark:border-sky-700',
    xWinCellClass:
      'bg-rose-50 dark:bg-rose-950/65 border-rose-300 dark:border-rose-600',
    oWinCellClass:
      'bg-sky-50 dark:bg-sky-950/65 border-sky-300 dark:border-sky-600',
  },
  forest: {
    id: 'forest',
    name: 'Emerald Club',
    description: 'Burnished Gold X & Jade O on billiard felt',
    active: true,
    featured: false,
    swatchX: 'bg-amber-500',
    swatchO: 'bg-emerald-600',
    swatchBoard: 'bg-emerald-900',
    swatchCell: 'bg-emerald-50 dark:bg-emerald-950',
    swatchBoardHex: '#064E3B',
    swatchCellHex: '#ECFDF5',
    pageBgClass: 'bg-[#EFF5F1] dark:bg-[#07140F]',
    headerClass:
      'bg-[#F9FCFA]/90 dark:bg-[#0B1D16]/90 border-emerald-200/80 dark:border-emerald-900/80',
    surfaceCardClass:
      'bg-white/95 dark:bg-[#0C1F17] border-emerald-200/85 dark:border-emerald-900/80',
    boardFrameClass:
      'bg-emerald-900 dark:bg-emerald-950 border-emerald-700 dark:border-emerald-800 shadow-md',
    cellIdleClass:
      'bg-[#FAFCFB] dark:bg-[#0F271E] border-emerald-700/25 dark:border-emerald-800/80',
    cellHoverClass: 'hover:bg-emerald-50 dark:hover:bg-[#143327]',
    lastMoveRingClass: 'ring-2 ring-amber-500/65 dark:ring-amber-400/65',
    accentButtonClass:
      'bg-emerald-800 text-white dark:bg-emerald-400 dark:text-slate-950',
    xTextClass: 'text-amber-600 dark:text-amber-400',
    oTextClass: 'text-emerald-600 dark:text-emerald-400',
    xStrokeHex: '#D97706',
    oStrokeHex: '#059669',
    xActiveCardClass:
      'bg-amber-50/95 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700',
    oActiveCardClass:
      'bg-emerald-50/95 dark:bg-emerald-950/45 border-emerald-300 dark:border-emerald-700',
    xWinCellClass:
      'bg-amber-50 dark:bg-amber-950/65 border-amber-400 dark:border-amber-600',
    oWinCellClass:
      'bg-emerald-50 dark:bg-emerald-900/70 border-emerald-400 dark:border-emerald-500',
  },
  sunset: {
    id: 'sunset',
    name: 'Terracotta & Indigo',
    description: 'Warm Coral X & Deep Indigo O on sandstone',
    active: true,
    featured: false,
    swatchX: 'bg-orange-600',
    swatchO: 'bg-indigo-600',
    swatchBoard: 'bg-stone-300 dark:bg-zinc-800',
    swatchCell: 'bg-stone-50 dark:bg-zinc-900',
    swatchBoardHex: '#D6D3D1',
    swatchCellHex: '#FAFAF9',
    pageBgClass: 'bg-[#F8F3EE] dark:bg-[#141016]',
    headerClass:
      'bg-[#FCF9F6]/90 dark:bg-[#1B161F]/90 border-stone-200/90 dark:border-zinc-800/90',
    surfaceCardClass:
      'bg-white/95 dark:bg-[#1B161F] border-stone-200/90 dark:border-zinc-800',
    boardFrameClass:
      'bg-stone-200/95 dark:bg-zinc-800/95 border-stone-300 dark:border-zinc-700 shadow-sm',
    cellIdleClass:
      'bg-[#FFFDFB] dark:bg-[#231D28] border-stone-200/90 dark:border-zinc-700/80',
    cellHoverClass: 'hover:bg-orange-50/50 dark:hover:bg-[#2B2331]',
    lastMoveRingClass: 'ring-2 ring-orange-400/70 dark:ring-orange-500/65',
    accentButtonClass:
      'bg-indigo-700 text-white dark:bg-indigo-400 dark:text-slate-950',
    xTextClass: 'text-orange-600 dark:text-orange-400',
    oTextClass: 'text-indigo-600 dark:text-indigo-400',
    xStrokeHex: '#EA580C',
    oStrokeHex: '#4F46E5',
    xActiveCardClass:
      'bg-orange-50/95 dark:bg-orange-950/35 border-orange-300 dark:border-orange-700',
    oActiveCardClass:
      'bg-indigo-50/95 dark:bg-indigo-950/35 border-indigo-300 dark:border-indigo-700',
    xWinCellClass:
      'bg-orange-50 dark:bg-orange-950/65 border-orange-400 dark:border-orange-600',
    oWinCellClass:
      'bg-indigo-50 dark:bg-indigo-950/65 border-indigo-400 dark:border-indigo-600',
  },
  ocean: {
    id: 'ocean',
    name: 'Oceanic Glass',
    description: 'Crisp Cyan X & Royal Violet O on sea mist',
    active: true,
    featured: false,
    swatchX: 'bg-cyan-600',
    swatchO: 'bg-violet-600',
    swatchBoard: 'bg-sky-200 dark:bg-slate-800',
    swatchCell: 'bg-white dark:bg-slate-900',
    swatchBoardHex: '#BAE6FD',
    swatchCellHex: '#FFFFFF',
    pageBgClass: 'bg-[#ECF4FA] dark:bg-[#07111E]',
    headerClass:
      'bg-white/85 dark:bg-[#0B1728]/88 border-sky-200/80 dark:border-slate-800',
    surfaceCardClass:
      'bg-white/95 dark:bg-[#0B1728] border-sky-200/80 dark:border-slate-800',
    boardFrameClass:
      'bg-sky-200/80 dark:bg-slate-800/90 border-sky-300/80 dark:border-sky-900/80 shadow-sm',
    cellIdleClass:
      'bg-white/95 dark:bg-[#0F1E33] border-sky-200/80 dark:border-slate-700/80',
    cellHoverClass: 'hover:bg-sky-50 dark:hover:bg-[#142742]',
    lastMoveRingClass: 'ring-2 ring-cyan-500/65 dark:ring-cyan-400/65',
    accentButtonClass:
      'bg-sky-700 text-white dark:bg-cyan-400 dark:text-slate-950',
    xTextClass: 'text-cyan-600 dark:text-cyan-400',
    oTextClass: 'text-violet-600 dark:text-violet-400',
    xStrokeHex: '#0891B2',
    oStrokeHex: '#7C3AED',
    xActiveCardClass:
      'bg-cyan-50/95 dark:bg-cyan-950/35 border-cyan-300 dark:border-cyan-700',
    oActiveCardClass:
      'bg-violet-50/95 dark:bg-violet-950/35 border-violet-300 dark:border-violet-700',
    xWinCellClass:
      'bg-cyan-50 dark:bg-cyan-950/65 border-cyan-400 dark:border-cyan-600',
    oWinCellClass:
      'bg-violet-50 dark:bg-violet-950/65 border-violet-400 dark:border-violet-600',
  },
  midnight: {
    id: 'midnight',
    name: 'Obsidian Gold',
    description: 'Champagne Gold X & Teal O on deep obsidian',
    active: true,
    featured: false,
    swatchX: 'bg-amber-400',
    swatchO: 'bg-teal-400',
    swatchBoard: 'bg-slate-900',
    swatchCell: 'bg-slate-800',
    swatchBoardHex: '#0F172A',
    swatchCellHex: '#1E293B',
    pageBgClass: 'bg-[#ECEEF2] dark:bg-[#050811]',
    headerClass:
      'bg-white/90 dark:bg-[#0A0F1D]/90 border-slate-300/80 dark:border-slate-800',
    surfaceCardClass:
      'bg-white dark:bg-[#0A0F1D] border-slate-300/80 dark:border-slate-800',
    boardFrameClass:
      'bg-slate-900 dark:bg-[#0E1528] border-slate-700 dark:border-amber-500/30 shadow-md',
    cellIdleClass:
      'bg-slate-800/95 dark:bg-[#141D35] border-slate-700 dark:border-slate-700/80',
    cellHoverClass: 'hover:bg-slate-700/90 dark:hover:bg-[#1A2542]',
    lastMoveRingClass: 'ring-2 ring-amber-400/75',
    accentButtonClass:
      'bg-amber-500 text-slate-950 dark:bg-amber-400 dark:text-slate-950',
    xTextClass: 'text-amber-400 dark:text-amber-400',
    oTextClass: 'text-teal-400 dark:text-teal-400',
    xStrokeHex: '#FBBF24',
    oStrokeHex: '#2DD4BF',
    xActiveCardClass:
      'bg-amber-50/90 dark:bg-amber-950/40 border-amber-400 dark:border-amber-600',
    oActiveCardClass:
      'bg-teal-50/90 dark:bg-teal-950/40 border-teal-400 dark:border-teal-600',
    xWinCellClass:
      'bg-amber-950/80 border-amber-400',
    oWinCellClass:
      'bg-teal-950/80 border-teal-400',
  },
  monochrome: {
    id: 'monochrome',
    name: 'Editorial Ink',
    description: 'High-contrast graphite & crisp newsprint',
    active: true,
    featured: false,
    swatchX: 'bg-slate-900 dark:bg-white',
    swatchO: 'bg-slate-500',
    swatchBoard: 'bg-neutral-300 dark:bg-neutral-800',
    swatchCell: 'bg-white dark:bg-neutral-900',
    swatchBoardHex: '#D4D4D4',
    swatchCellHex: '#FFFFFF',
    pageBgClass: 'bg-[#F5F5F4] dark:bg-[#0A0A0B]',
    headerClass:
      'bg-white/90 dark:bg-neutral-950/90 border-neutral-200 dark:border-neutral-800',
    surfaceCardClass:
      'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800',
    boardFrameClass:
      'bg-neutral-200/95 dark:bg-neutral-800/95 border-neutral-300 dark:border-neutral-700 shadow-sm',
    cellIdleClass:
      'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700/80',
    cellHoverClass: 'hover:bg-neutral-50 dark:hover:bg-neutral-800',
    lastMoveRingClass: 'ring-2 ring-neutral-500/75 dark:ring-neutral-400/75',
    accentButtonClass:
      'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950',
    xTextClass: 'text-neutral-900 dark:text-white',
    oTextClass: 'text-neutral-500 dark:text-neutral-400',
    xStrokeHex: '#171717',
    oStrokeHex: '#737373',
    xActiveCardClass:
      'bg-neutral-100 dark:bg-neutral-800/85 border-neutral-500 dark:border-neutral-400',
    oActiveCardClass:
      'bg-neutral-100 dark:bg-neutral-800/85 border-neutral-500 dark:border-neutral-400',
    xWinCellClass:
      'bg-neutral-100 dark:bg-neutral-800 border-neutral-600 dark:border-neutral-300',
    oWinCellClass:
      'bg-neutral-100 dark:bg-neutral-800 border-neutral-600 dark:border-neutral-300',
  },
};

export function mergeThemesWithRemote(remoteThemes?: RemoteThemesConfig): ThemePreset[] {
  const mergedMap = new Map<string, ThemePreset>();
  for (const preset of Object.values(THEME_PRESETS)) {
    mergedMap.set(preset.id, {...preset});
  }

  for (const remote of remoteThemes?.themes ?? []) {
    const existing = mergedMap.get(remote.id);
    const fallbackBase =
      existing ??
      THEME_PRESETS[(remote.baseThemeId as BuiltInThemeId) || 'classic'] ??
      THEME_PRESETS.classic;

    mergedMap.set(remote.id, {
      ...fallbackBase,
      id: remote.id,
      name: remote.label ?? existing?.name ?? remote.id,
      description: remote.description ?? existing?.description ?? 'Live remote board theme',
      active: remote.active !== false,
      featured: Boolean(remote.featured),
      badge: remote.badge,
      gradient: remote.gradient ?? existing?.gradient,
      customColors: remote.colors ?? existing?.customColors,
      swatchBoardHex: remote.colors?.boardBg ?? existing?.swatchBoardHex ?? fallbackBase.swatchBoardHex,
      swatchCellHex: remote.colors?.cellBg ?? existing?.swatchCellHex ?? fallbackBase.swatchCellHex,
      xStrokeHex: remote.colors?.xColor ?? existing?.xStrokeHex ?? fallbackBase.xStrokeHex,
      oStrokeHex: remote.colors?.oColor ?? existing?.oStrokeHex ?? fallbackBase.oStrokeHex,
    });
  }

  const activeThemes = Array.from(mergedMap.values()).filter((theme) => theme.active);
  if (activeThemes.length === 0) {
    return [{...THEME_PRESETS.classic}];
  }

  // Keep featured themes first while preserving stable relative ordering
  return activeThemes.sort((a, b) => Number(b.featured) - Number(a.featured));
}

export function resolveActiveTheme(
  selectedId: BoardThemeId,
  remoteThemes?: RemoteThemesConfig
): ThemePreset {
  const available = mergeThemesWithRemote(remoteThemes);
  const direct = available.find((t) => t.id === selectedId);
  if (direct) return direct;

  if (remoteThemes?.defaultThemeId) {
    const remoteDefault = available.find((t) => t.id === remoteThemes.defaultThemeId);
    if (remoteDefault) return remoteDefault;
  }

  return available[0] ?? THEME_PRESETS.classic;
}

