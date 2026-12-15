import type {AIDifficulty, CellValue, MoveRecord, Player, RuleVariant, WinInfo} from '../types/game';

export const WIN_LINES: ReadonlyArray<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createEmptyBoard(): CellValue[] {
  return Array<CellValue>(9).fill(null);
}

export function checkWinner(board: CellValue[]): WinInfo | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return {winner: mark, line: [a, b, c]};
    }
  }
  return null;
}

export function isBoardFull(board: CellValue[]): boolean {
  return board.every((cell) => cell !== null);
}

export function getPlayerQueue(history: MoveRecord[], player: Player): number[] {
  return history.filter((m) => m.player === player).map((m) => m.index);
}

export function getNextToFadeIndex(
  history: MoveRecord[],
  player: Player,
  variant: RuleVariant
): number | null {
  if (variant !== 'bolt') return null;
  const queue = getPlayerQueue(history, player);
  return queue.length >= 3 ? queue[0] : null;
}

export function applyMove(
  board: CellValue[],
  history: MoveRecord[],
  index: number,
  player: Player,
  variant: RuleVariant
): {board: CellValue[]; history: MoveRecord[]; removedIndex: number | null} {
  if (index < 0 || index > 8 || board[index] !== null) {
    return {board, history, removedIndex: null};
  }

  const nextBoard = [...board];
  let nextHistory = [...history];
  let removedIndex: number | null = null;

  if (variant === 'bolt') {
    const playerMoves = nextHistory.filter((m) => m.player === player);
    if (playerMoves.length >= 3) {
      const oldest = playerMoves[0];
      removedIndex = oldest.index;
      nextBoard[oldest.index] = null;
      let removedOnce = false;
      nextHistory = nextHistory.filter((m) => {
        if (!removedOnce && m.player === player && m.index === oldest.index) {
          removedOnce = true;
          return false;
        }
        return true;
      });
    }
  }

  nextBoard[index] = player;
  nextHistory.push({index, player});

  return {board: nextBoard, history: nextHistory, removedIndex};
}

function getAvailableMoves(board: CellValue[]): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) moves.push(i);
  }
  return moves;
}

function findImmediateWinningMove(
  board: CellValue[],
  history: MoveRecord[],
  player: Player,
  variant: RuleVariant
): number | null {
  for (const idx of getAvailableMoves(board)) {
    const {board: sim} = applyMove(board, history, idx, player, variant);
    const win = checkWinner(sim);
    if (win?.winner === player) return idx;
  }
  return null;
}

function minimaxClassic(
  board: CellValue[],
  depth: number,
  isMaximizing: boolean,
  aiPlayer: Player,
  humanPlayer: Player,
  alpha: number,
  beta: number
): number {
  const win = checkWinner(board);
  if (win) {
    return win.winner === aiPlayer ? 10 - depth : depth - 10;
  }
  if (isBoardFull(board)) return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = aiPlayer;
        const score = minimaxClassic(board, depth + 1, false, aiPlayer, humanPlayer, alpha, beta);
        board[i] = null;
        best = Math.max(best, score);
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = humanPlayer;
        const score = minimaxClassic(board, depth + 1, true, aiPlayer, humanPlayer, alpha, beta);
        board[i] = null;
        best = Math.min(best, score);
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
    }
    return best;
  }
}

function evaluateBoltHeuristic(board: CellValue[], aiPlayer: Player, humanPlayer: Player): number {
  let score = 0;
  for (const [a, b, c] of WIN_LINES) {
    const line = [board[a], board[b], board[c]];
    const aiCount = line.filter((v) => v === aiPlayer).length;
    const huCount = line.filter((v) => v === humanPlayer).length;
    if (aiCount > 0 && huCount === 0) score += aiCount * aiCount;
    if (huCount > 0 && aiCount === 0) score -= huCount * huCount;
  }
  if (board[4] === aiPlayer) score += 2;
  if (board[4] === humanPlayer) score -= 2;
  return score;
}

function minimaxBolt(
  board: CellValue[],
  history: MoveRecord[],
  depth: number,
  maxDepth: number,
  isMaximizing: boolean,
  aiPlayer: Player,
  humanPlayer: Player,
  alpha: number,
  beta: number
): number {
  const win = checkWinner(board);
  if (win) {
    return win.winner === aiPlayer ? 100 - depth : depth - 100;
  }
  if (depth >= maxDepth) {
    return evaluateBoltHeuristic(board, aiPlayer, humanPlayer);
  }

  const moves = getAvailableMoves(board);
  if (isMaximizing) {
    let best = -Infinity;
    for (const idx of moves) {
      const sim = applyMove(board, history, idx, aiPlayer, 'bolt');
      const score = minimaxBolt(
        sim.board,
        sim.history,
        depth + 1,
        maxDepth,
        false,
        aiPlayer,
        humanPlayer,
        alpha,
        beta
      );
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const idx of moves) {
      const sim = applyMove(board, history, idx, humanPlayer, 'bolt');
      const score = minimaxBolt(
        sim.board,
        sim.history,
        depth + 1,
        maxDepth,
        true,
        aiPlayer,
        humanPlayer,
        alpha,
        beta
      );
      best = Math.min(best, score);
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function getAIMove(
  board: CellValue[],
  history: MoveRecord[],
  aiPlayer: Player,
  difficulty: AIDifficulty,
  variant: RuleVariant
): number {
  const available = getAvailableMoves(board);
  if (available.length === 0) return -1;

  const humanPlayer: Player = aiPlayer === 'X' ? 'O' : 'X';

  // Casual: mostly playful, occasionally takes an obvious win
  if (difficulty === 'casual') {
    if (Math.random() < 0.45) {
      const winMove = findImmediateWinningMove(board, history, aiPlayer, variant);
      if (winMove !== null) return winMove;
    }
    return available[Math.floor(Math.random() * available.length)];
  }

  // Clever: always takes immediate win, blocks immediate loss, otherwise 55% optimal / 45% positional
  if (difficulty === 'clever') {
    const winMove = findImmediateWinningMove(board, history, aiPlayer, variant);
    if (winMove !== null) return winMove;

    const blockMove = findImmediateWinningMove(board, history, humanPlayer, variant);
    if (blockMove !== null) return blockMove;

    if (Math.random() < 0.45) {
      const preferred = [4, 0, 2, 6, 8].filter((i) => board[i] === null);
      if (preferred.length > 0) {
        return preferred[Math.floor(Math.random() * preferred.length)];
      }
      return available[Math.floor(Math.random() * available.length)];
    }
  }

  // Grandmaster (and smart fallback for Clever)
  if (variant === 'classic' && available.length === 9) {
    // Classic opening variety among optimal cells (center or corners)
    const openings = [4, 0, 2, 6, 8];
    return openings[Math.floor(Math.random() * openings.length)];
  }

  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of available) {
    let score: number;
    if (variant === 'classic') {
      const copy = [...board];
      copy[idx] = aiPlayer;
      score = minimaxClassic(copy, 0, false, aiPlayer, humanPlayer, -Infinity, Infinity);
    } else {
      const sim = applyMove(board, history, idx, aiPlayer, 'bolt');
      score = minimaxBolt(sim.board, sim.history, 0, 5, false, aiPlayer, humanPlayer, -Infinity, Infinity);
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? available[0];
}
