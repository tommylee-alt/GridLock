import type {
  AIDifficulty,
  AIOpeningVariety,
  AIPace,
  AIStyle,
  CellValue,
  MoveRecord,
  Player,
  RemoteAISettingsConfig,
  RuleVariant,
  WinInfo,
} from '../types/game';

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

export interface AIOptions {
  difficulty: AIDifficulty;
  style?: AIStyle;
  openingVariety?: AIOpeningVariety;
  remoteConfig?: RemoteAISettingsConfig;
}

export function getAIPaceDelayMs(
  pace: AIPace,
  remoteConfig?: RemoteAISettingsConfig
): number {
  switch (pace) {
    case 'instant':
      return remoteConfig?.reactionDelays.instantMs ?? 120;
    case 'deliberate':
      return remoteConfig?.reactionDelays.deliberateMs ?? 780;
    case 'natural':
    default:
      return remoteConfig?.reactionDelays.naturalMs ?? 400;
  }
}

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
  // Ordered strategically (center, corners, edges) to maximize alpha-beta pruning
  const order = [4, 0, 2, 6, 8, 1, 3, 5, 7];
  const moves: number[] = [];
  for (const i of order) {
    if (board[i] === null) moves.push(i);
  }
  return moves;
}

function findImmediateWinningMoves(
  board: CellValue[],
  history: MoveRecord[],
  player: Player,
  variant: RuleVariant
): number[] {
  const wins: number[] = [];
  for (const idx of getAvailableMoves(board)) {
    const {board: sim} = applyMove(board, history, idx, player, variant);
    const win = checkWinner(sim);
    if (win?.winner === player) wins.push(idx);
  }
  return wins;
}

function findImmediateWinningMove(
  board: CellValue[],
  history: MoveRecord[],
  player: Player,
  variant: RuleVariant
): number | null {
  const wins = findImmediateWinningMoves(board, history, player, variant);
  return wins.length > 0 ? wins[0] : null;
}

function findForkMoves(
  board: CellValue[],
  history: MoveRecord[],
  player: Player,
  variant: RuleVariant
): number[] {
  const forks: number[] = [];
  for (const idx of getAvailableMoves(board)) {
    const sim = applyMove(board, history, idx, player, variant);
    if (checkWinner(sim.board)?.winner === player) continue;
    const threats = findImmediateWinningMoves(sim.board, sim.history, player, variant);
    if (threats.length >= 2) {
      forks.push(idx);
    }
  }
  return forks;
}

function minimaxClassic(
  board: CellValue[],
  depth: number,
  isMaximizing: boolean,
  aiPlayer: Player,
  humanPlayer: Player,
  alpha: number,
  beta: number,
  memo: Map<string, number>
): number {
  const win = checkWinner(board);
  if (win) {
    return win.winner === aiPlayer ? 20 - depth : depth - 20;
  }
  if (isBoardFull(board)) return 0;

  const key = `${isMaximizing ? '1' : '0'}:${board.map((c) => c ?? '-').join('')}`;
  const cached = memo.get(key);
  if (cached !== undefined && alpha === -Infinity && beta === Infinity) {
    return cached;
  }

  const moves = getAvailableMoves(board);
  if (isMaximizing) {
    let best = -Infinity;
    for (const i of moves) {
      board[i] = aiPlayer;
      const score = minimaxClassic(board, depth + 1, false, aiPlayer, humanPlayer, alpha, beta, memo);
      board[i] = null;
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    if (alpha === -Infinity && beta === Infinity) memo.set(key, best);
    return best;
  } else {
    let best = Infinity;
    for (const i of moves) {
      board[i] = humanPlayer;
      const score = minimaxClassic(board, depth + 1, true, aiPlayer, humanPlayer, alpha, beta, memo);
      board[i] = null;
      best = Math.min(best, score);
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    if (alpha === -Infinity && beta === Infinity) memo.set(key, best);
    return best;
  }
}

function evaluateBoltHeuristic(
  board: CellValue[],
  history: MoveRecord[],
  aiPlayer: Player,
  humanPlayer: Player,
  style: AIStyle,
  offenseScale = 1,
  defenseScale = 1
): number {
  const aiFade = getNextToFadeIndex(history, aiPlayer, 'bolt');
  const huFade = getNextToFadeIndex(history, humanPlayer, 'bolt');
  let score = 0;

  for (const [a, b, c] of WIN_LINES) {
    const indices = [a, b, c];
    let aiCount = 0;
    let huCount = 0;
    let aiFadePenalty = 0;
    let huFadePenalty = 0;

    for (const idx of indices) {
      if (board[idx] === aiPlayer) {
        aiCount++;
        if (idx === aiFade) aiFadePenalty += 0.65;
      } else if (board[idx] === humanPlayer) {
        huCount++;
        if (idx === huFade) huFadePenalty += 0.65;
      }
    }

    if (aiCount > 0 && huCount === 0) {
      const eff = Math.max(0.2, aiCount - aiFadePenalty);
      const offenseWeight =
        (style === 'aggressive' ? 1.35 : style === 'defensive' ? 0.95 : 1.1) * offenseScale;
      score += eff * eff * 4 * offenseWeight;
    }
    if (huCount > 0 && aiCount === 0) {
      const eff = Math.max(0.2, huCount - huFadePenalty);
      const defenseWeight =
        (style === 'defensive' ? 1.4 : style === 'aggressive' ? 0.95 : 1.15) * defenseScale;
      score -= eff * eff * 4 * defenseWeight;
    }
  }

  if (board[4] === aiPlayer) score += aiFade === 4 ? 1 : 5;
  if (board[4] === humanPlayer) score -= huFade === 4 ? 1 : 5;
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
  beta: number,
  style: AIStyle,
  offenseScale: number,
  defenseScale: number,
  memo: Map<string, number>
): number {
  const win = checkWinner(board);
  if (win) {
    return win.winner === aiPlayer ? 200 - depth * 4 : depth * 4 - 200;
  }
  if (depth >= maxDepth) {
    return evaluateBoltHeuristic(
      board,
      history,
      aiPlayer,
      humanPlayer,
      style,
      offenseScale,
      defenseScale
    );
  }

  const aiQ = getPlayerQueue(history, aiPlayer).join(',');
  const huQ = getPlayerQueue(history, humanPlayer).join(',');
  const stateKey = `${depth}:${maxDepth}:${isMaximizing ? '1' : '0'}:${aiQ}|${huQ}`;
  const cached = memo.get(stateKey);
  if (cached !== undefined) return cached;

  const moves = getAvailableMoves(board);
  let best: number;

  if (isMaximizing) {
    best = -Infinity;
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
        beta,
        style,
        offenseScale,
        defenseScale,
        memo
      );
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
  } else {
    best = Infinity;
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
        beta,
        style,
        offenseScale,
        defenseScale,
        memo
      );
      best = Math.min(best, score);
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
  }

  if (memo.size < 4000) {
    memo.set(stateKey, best);
  }
  return best;
}

function getStyleTieBreaker(
  board: CellValue[],
  history: MoveRecord[],
  idx: number,
  aiPlayer: Player,
  humanPlayer: Player,
  variant: RuleVariant,
  style: AIStyle
): number {
  const sim = applyMove(board, history, idx, aiPlayer, variant);
  const myThreats = findImmediateWinningMoves(sim.board, sim.history, aiPlayer, variant).length;
  const oppForksRemaining = findForkMoves(sim.board, sim.history, humanPlayer, variant).length;

  let bonus = 0;
  if (style === 'aggressive') {
    bonus += myThreats * 2.2;
    if (idx === 0 || idx === 2 || idx === 6 || idx === 8) bonus += 0.6;
  } else if (style === 'defensive') {
    bonus -= oppForksRemaining * 2.5;
    if (idx === 4) bonus += 1.0;
  } else {
    bonus += myThreats * 0.8 - oppForksRemaining * 0.8;
    if (idx === 4) bonus += 0.3;
  }
  return bonus;
}

export function getAIMove(
  board: CellValue[],
  history: MoveRecord[],
  aiPlayer: Player,
  difficultyOrOptions: AIDifficulty | AIOptions,
  variant: RuleVariant
): number {
  const options: AIOptions =
    typeof difficultyOrOptions === 'string'
      ? {difficulty: difficultyOrOptions, style: 'balanced', openingVariety: 'varied'}
      : difficultyOrOptions;

  const difficulty = options.difficulty;
  const style: AIStyle = options.style ?? 'balanced';
  const openingVariety: AIOpeningVariety = options.openingVariety ?? 'varied';
  const rc = options.remoteConfig;
  const casualWinChance = rc?.casualWinChance ?? 0.5;
  const cleverHeuristicChance = rc?.cleverHeuristicChance ?? 0.38;
  const offenseScale = rc?.offenseWeight ?? 1.0;
  const defenseScale = rc?.defenseWeight ?? 1.0;

  const available = getAvailableMoves(board);
  if (available.length === 0) return -1;

  const humanPlayer: Player = aiPlayer === 'X' ? 'O' : 'X';

  // Casual: approachable play, takes obvious win based on live casualWinChance
  if (difficulty === 'casual') {
    if (Math.random() < casualWinChance) {
      const winMove = findImmediateWinningMove(board, history, aiPlayer, variant);
      if (winMove !== null) return winMove;
    }
    return available[Math.floor(Math.random() * available.length)];
  }

  // Always take immediate winning move for Clever, Tactician, and Grandmaster
  const immediateWin = findImmediateWinningMove(board, history, aiPlayer, variant);
  if (immediateWin !== null) return immediateWin;

  // Clever: blocks immediate threat, mixes positional heuristics & shallow search
  if (difficulty === 'clever') {
    const blockMove = findImmediateWinningMove(board, history, humanPlayer, variant);
    if (blockMove !== null) return blockMove;

    if (Math.random() < cleverHeuristicChance) {
      const preferred = (style === 'defensive' ? [4, 0, 2, 6, 8] : [0, 2, 6, 8, 4]).filter(
        (i) => board[i] === null
      );
      if (preferred.length > 0) {
        return preferred[Math.floor(Math.random() * Math.min(3, preferred.length))];
      }
      return available[Math.floor(Math.random() * available.length)];
    }
  }

  // Tactician: always blocks, spots & creates forks, uses configurable Bolt search depth
  if (difficulty === 'tactician') {
    const blockMove = findImmediateWinningMove(board, history, humanPlayer, variant);
    if (blockMove !== null) return blockMove;

    if (style !== 'defensive') {
      const forks = findForkMoves(board, history, aiPlayer, variant);
      if (forks.length > 0) return forks[0];
    }

    const oppForks = findForkMoves(board, history, humanPlayer, variant);
    if (oppForks.length === 1 && style !== 'aggressive') {
      return oppForks[0];
    }
  }

  // Classic opening handling
  if (variant === 'classic' && available.length === 9) {
    if (openingVariety === 'strict') {
      return style === 'aggressive' ? 0 : 4;
    }
    const openings = style === 'defensive' ? [4, 4, 0, 2, 6, 8] : [0, 2, 6, 8, 4];
    return openings[Math.floor(Math.random() * openings.length)];
  }

  const boltDepth =
    difficulty === 'grandmaster'
      ? (rc?.boltDepthGrandmaster ?? 7)
      : difficulty === 'tactician'
        ? (rc?.boltDepthTactician ?? 5)
        : (rc?.boltDepthClever ?? 3);
  const classicMemo = new Map<string, number>();
  const boltMemo = new Map<string, number>();

  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of available) {
    let baseScore: number;
    if (variant === 'classic') {
      const copy = [...board];
      copy[idx] = aiPlayer;
      baseScore = minimaxClassic(copy, 0, false, aiPlayer, humanPlayer, -Infinity, Infinity, classicMemo);
    } else {
      const sim = applyMove(board, history, idx, aiPlayer, 'bolt');
      baseScore = minimaxBolt(
        sim.board,
        sim.history,
        0,
        boltDepth,
        false,
        aiPlayer,
        humanPlayer,
        -Infinity,
        Infinity,
        style,
        offenseScale,
        defenseScale,
        boltMemo
      );
    }

    const tieBreaker =
      difficulty === 'tactician' || difficulty === 'grandmaster'
        ? getStyleTieBreaker(board, history, idx, aiPlayer, humanPlayer, variant, style) * 0.1
        : 0;
    const totalScore = Math.round((baseScore + tieBreaker) * 100) / 100;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestMoves = [idx];
    } else if (totalScore === bestScore) {
      bestMoves.push(idx);
    }
  }

  if (openingVariety === 'strict' && bestMoves.length > 0) {
    return bestMoves[0];
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? available[0];
}
