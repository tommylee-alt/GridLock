import React, {useRef} from 'react';
import type {CellValue, Player, WinInfo} from '../types/game';
import {THEME_PRESETS, type BoardThemeId, type ThemePreset} from '../utils/themePresets';

interface GameBoardProps {
  board: CellValue[];
  winInfo: WinInfo | null;
  disabled: boolean;
  nextToFadeIndex: number | null;
  lastMoveIndex: number | null;
  currentTurn: Player;
  boardTheme: BoardThemeId;
  themePreset?: ThemePreset;
  highlightLastMove: boolean;
  showMoveHints: boolean;
  animationsEnabled: boolean;
  onCellClick: (index: number) => void;
}

const CELL_CENTERS: ReadonlyArray<{x: number; y: number}> = [
  {x: 50, y: 50},
  {x: 150, y: 50},
  {x: 250, y: 50},
  {x: 50, y: 150},
  {x: 150, y: 150},
  {x: 250, y: 150},
  {x: 50, y: 250},
  {x: 150, y: 250},
  {x: 250, y: 250},
];

export const GameBoard: React.FC<GameBoardProps> = ({
  board,
  winInfo,
  disabled,
  nextToFadeIndex,
  lastMoveIndex,
  currentTurn,
  boardTheme,
  themePreset,
  highlightLastMove,
  showMoveHints,
  animationsEnabled,
  onCellClick,
}) => {
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const winSet = new Set(winInfo?.line ?? []);
  const theme =
    themePreset ??
    THEME_PRESETS[boardTheme as keyof typeof THEME_PRESETS] ??
    THEME_PRESETS.classic;

  let lineCoords: {x1: number; y1: number; x2: number; y2: number} | null = null;
  if (winInfo) {
    const start = CELL_CENTERS[winInfo.line[0]];
    const end = CELL_CENTERS[winInfo.line[2]];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy) || 1;
    const extend = 26;
    lineCoords = {
      x1: start.x - (dx / len) * extend,
      y1: start.y - (dy / len) * extend,
      x2: end.x + (dx / len) * extend,
      y2: end.y + (dy / len) * extend,
    };
  }

  const handleCellKeyDown = (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    const row = Math.floor(index / 3);
    const col = index % 3;
    let targetIndex: number | null = null;

    if (e.key === 'ArrowRight') {
      targetIndex = row * 3 + ((col + 1) % 3);
    } else if (e.key === 'ArrowLeft') {
      targetIndex = row * 3 + ((col + 2) % 3);
    } else if (e.key === 'ArrowDown') {
      targetIndex = ((row + 1) % 3) * 3 + col;
    } else if (e.key === 'ArrowUp') {
      targetIndex = ((row + 2) % 3) * 3 + col;
    } else if (e.key === 'Home') {
      targetIndex = 0;
    } else if (e.key === 'End') {
      targetIndex = 8;
    }

    if (targetIndex !== null) {
      e.preventDefault();
      cellRefs.current[targetIndex]?.focus();
    }
  };

  return (
    <div
      className={`relative w-full max-w-[380px] sm:max-w-[430px] lg:max-w-[470px] aspect-square mx-auto p-3 sm:p-4 rounded-3xl border shadow-sm select-none transition-colors gx-theme-board ${theme.boardFrameClass}`}
    >
      <div
        className="grid grid-cols-3 grid-rows-3 gap-2.5 sm:gap-3 w-full h-full"
        role="group"
        aria-label="Tic-Tac-Toe 3 by 3 board"
      >
        {board.map((cell, index) => {
          const isWinningCell = winSet.has(index);
          const isFading = nextToFadeIndex === index;
          const isLastMove = highlightLastMove && lastMoveIndex === index && !winInfo;
          const isClickable = !disabled && cell === null;

          const row = Math.floor(index / 3) + 1;
          const col = (index % 3) + 1;
          const ariaLabel = `Cell ${index + 1}, Row ${row}, Column ${col}${cell ? `, marked ${cell}` : ', empty'}${
            isFading ? ', oldest mark will clear next' : ''
          }`;

          return (
            <button
              key={index}
              ref={(el) => {
                cellRefs.current[index] = el;
              }}
              type="button"
              aria-pressed={cell !== null}
              aria-disabled={!isClickable}
              onClick={() => {
                if (isClickable) {
                  onCellClick(index);
                }
              }}
              onKeyDown={(e) => handleCellKeyDown(index, e)}
              aria-label={ariaLabel}
              className={`group relative flex items-center justify-center rounded-2xl border transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 ${
                isWinningCell
                  ? winInfo?.winner === 'X'
                    ? theme.xWinCellClass
                    : theme.oWinCellClass
                  : `gx-theme-cell ${theme.cellIdleClass}`
              } ${
                isClickable
                  ? `${theme.cellHoverClass} active:scale-[0.96] cursor-pointer shadow-xs`
                  : 'cursor-default'
              } ${isLastMove ? theme.lastMoveRingClass : ''}`}
            >
              {cell === 'X' && (
                <svg
                  viewBox="0 0 80 80"
                  className={`w-[56%] h-[56%] ${animationsEnabled ? 'animate-mark-in' : ''} transition-opacity ${
                    isFading ? 'opacity-35' : 'opacity-100'
                  }`}
                  aria-hidden="true"
                >
                  <line
                    x1="18"
                    y1="18"
                    x2="62"
                    y2="62"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                    className={`gx-theme-x ${theme.xTextClass}`}
                  />
                  <line
                    x1="62"
                    y1="18"
                    x2="18"
                    y2="62"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                    className={`gx-theme-x ${theme.xTextClass}`}
                  />
                </svg>
              )}

              {cell === 'O' && (
                <svg
                  viewBox="0 0 80 80"
                  className={`w-[56%] h-[56%] ${animationsEnabled ? 'animate-mark-in' : ''} transition-opacity ${
                    isFading ? 'opacity-35' : 'opacity-100'
                  }`}
                  aria-hidden="true"
                >
                  <circle
                    cx="40"
                    cy="40"
                    r="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    className={`gx-theme-o ${theme.oTextClass}`}
                  />
                </svg>
              )}

              {cell === null && isClickable && showMoveHints && (
                <span
                  className={`opacity-0 group-hover:opacity-20 group-focus-visible:opacity-25 transition-opacity font-display text-3xl sm:text-4xl font-bold pointer-events-none ${
                    currentTurn === 'X' ? `gx-theme-x ${theme.xTextClass}` : `gx-theme-o ${theme.oTextClass}`
                  }`}
                  aria-hidden="true"
                >
                  {currentTurn}
                </span>
              )}

              {isFading && (
                <span className="absolute bottom-1.5 text-[10px] font-medium tracking-tight text-slate-400 dark:text-slate-500">
                  Next out
                </span>
              )}
            </button>
          );
        })}
      </div>

      {lineCoords && winInfo && (
        <svg
          viewBox="0 0 300 300"
          className="pointer-events-none absolute inset-3 sm:inset-4 w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] h-[calc(100%-1.5rem)] sm:h-[calc(100%-2rem)]"
          aria-hidden="true"
        >
          <line
            x1={lineCoords.x1}
            y1={lineCoords.y1}
            x2={lineCoords.x2}
            y2={lineCoords.y2}
            stroke={winInfo.winner === 'X' ? theme.xStrokeHex : theme.oStrokeHex}
            strokeWidth="10"
            strokeLinecap="round"
            className={animationsEnabled ? 'animate-win-stroke' : ''}
          />
        </svg>
      )}
    </div>
  );
};
