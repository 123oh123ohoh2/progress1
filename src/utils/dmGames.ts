import type {
  DmTurnGameKind,
  DmTurnGameState,
  ElevatorGameState,
  RpsChoice,
} from '../types/studio';

export const DM_GAME_PREFIX = '[[dm-game:v1]]';

export const CONNECT4_ROWS = 6;
export const CONNECT4_COLS = 7;
export const ELEVATOR_MAX_FLOORS = 10;

export function createInitialElevatorState(): ElevatorGameState {
  return {
    floor: 1,
    maxFloors: ELEVATOR_MAX_FLOORS,
    phase: 'lobby',
    score: 0,
    bestFloor: 1,
    lastEvent: 'Elevator doors sealed. Press Enter Elevator to descend.',
    p1: { hp: 100, maxHp: 100, battery: 100, alive: true, floorsCleared: 0 },
    p2: { hp: 100, maxHp: 100, battery: 100, alive: true, floorsCleared: 0 },
  };
}

export function createInitialDmGame(
  kind: DmTurnGameKind,
  player1Handle: string,
  player2Handle: string
): DmTurnGameState {
  const p1 = player1Handle.trim().toLowerCase();
  const p2 = player2Handle.trim().toLowerCase();
  const gameId = `${kind}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  if (kind === 'tictactoe') {
    return {
      gameId,
      kind,
      player1: p1,
      player2: p2,
      board: Array(9).fill(0) as (0 | 1 | 2)[],
      nextTurn: 1,
      winner: 0,
      moveCount: 0,
    };
  }

  if (kind === 'connect4') {
    return {
      gameId,
      kind,
      player1: p1,
      player2: p2,
      board: Array(CONNECT4_ROWS * CONNECT4_COLS).fill(0) as (0 | 1 | 2)[],
      nextTurn: 1,
      winner: 0,
      moveCount: 0,
    };
  }

  if (kind === 'elevator') {
    return {
      gameId,
      kind: 'elevator',
      player1: p1,
      player2: p2,
      board: [],
      nextTurn: 1,
      winner: 0,
      moveCount: 0,
      elevator: createInitialElevatorState(),
    };
  }

  return {
    gameId,
    kind: 'rps',
    player1: p1,
    player2: p2,
    board: [],
    nextTurn: 1,
    winner: 0,
    moveCount: 0,
    rpsRound: 1,
    rpsScore1: 0,
    rpsScore2: 0,
    rpsChoice1: null,
    rpsChoice2: null,
    rpsLastReveal: null,
  };
}

export function getPlayerSlot(
  game: DmTurnGameState,
  handle: string
): 1 | 2 | null {
  const clean = handle.trim().toLowerCase();
  if (!clean) return null;
  if (game.player1.toLowerCase() === clean) return 1;
  if (game.player2.toLowerCase() === clean) return 2;
  return null;
}

const TTT_LINES: [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function evaluateTicTacToeWinner(
  board: (0 | 1 | 2)[]
): { winner: 0 | 1 | 2 | 'draw'; winningCells?: number[] } {
  for (const [a, b, c] of TTT_LINES) {
    if (board[a] !== 0 && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a] as 1 | 2, winningCells: [a, b, c] };
    }
  }
  if (board.every((cell) => cell !== 0)) {
    return { winner: 'draw' };
  }
  return { winner: 0 };
}

export function applyTicTacToeMove(
  game: DmTurnGameState,
  playerSlot: 1 | 2,
  cellIndex: number
): DmTurnGameState | null {
  if (game.kind !== 'tictactoe' || game.winner !== 0) return null;
  if (game.nextTurn !== playerSlot) return null;
  if (cellIndex < 0 || cellIndex >= 9 || game.board[cellIndex] !== 0) return null;

  const nextBoard = [...game.board];
  nextBoard[cellIndex] = playerSlot;
  const { winner, winningCells } = evaluateTicTacToeWinner(nextBoard);

  return {
    ...game,
    board: nextBoard,
    nextTurn: playerSlot === 1 ? 2 : 1,
    winner,
    ...(winningCells ? { winningCells } : {}),
    moveCount: game.moveCount + 1,
  };
}

export function evaluateConnect4Winner(
  board: (0 | 1 | 2)[]
): { winner: 0 | 1 | 2 | 'draw'; winningCells?: number[] } {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < CONNECT4_ROWS; r++) {
    for (let c = 0; c < CONNECT4_COLS; c++) {
      const idx = r * CONNECT4_COLS + c;
      const val = board[idx];
      if (val === 0) continue;
      for (const [dr, dc] of dirs) {
        const cells = [idx];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= CONNECT4_ROWS || nc < 0 || nc >= CONNECT4_COLS) break;
          const nIdx = nr * CONNECT4_COLS + nc;
          if (board[nIdx] !== val) break;
          cells.push(nIdx);
        }
        if (cells.length === 4) {
          return { winner: val as 1 | 2, winningCells: cells };
        }
      }
    }
  }
  if (board.every((cell) => cell !== 0)) {
    return { winner: 'draw' };
  }
  return { winner: 0 };
}

export function findConnect4DropRow(
  board: (0 | 1 | 2)[],
  col: number
): number {
  if (col < 0 || col >= CONNECT4_COLS) return -1;
  for (let r = CONNECT4_ROWS - 1; r >= 0; r--) {
    if (board[r * CONNECT4_COLS + col] === 0) {
      return r;
    }
  }
  return -1;
}

export function applyConnect4Move(
  game: DmTurnGameState,
  playerSlot: 1 | 2,
  col: number
): DmTurnGameState | null {
  if (game.kind !== 'connect4' || game.winner !== 0) return null;
  if (game.nextTurn !== playerSlot) return null;
  const row = findConnect4DropRow(game.board, col);
  if (row < 0) return null;

  const nextBoard = [...game.board];
  nextBoard[row * CONNECT4_COLS + col] = playerSlot;
  const { winner, winningCells } = evaluateConnect4Winner(nextBoard);

  return {
    ...game,
    board: nextBoard,
    nextTurn: playerSlot === 1 ? 2 : 1,
    winner,
    ...(winningCells ? { winningCells } : {}),
    moveCount: game.moveCount + 1,
  };
}

function resolveRpsRound(c1: RpsChoice, c2: RpsChoice): 1 | 2 | 'draw' {
  if (c1 === c2) return 'draw';
  if (
    (c1 === 'rock' && c2 === 'scissors') ||
    (c1 === 'paper' && c2 === 'rock') ||
    (c1 === 'scissors' && c2 === 'paper')
  ) {
    return 1;
  }
  return 2;
}

export function applyRpsMove(
  game: DmTurnGameState,
  playerSlot: 1 | 2,
  choice: RpsChoice
): DmTurnGameState | null {
  if (game.kind !== 'rps' || game.winner !== 0) return null;
  const c1 = playerSlot === 1 ? choice : game.rpsChoice1 ?? null;
  const c2 = playerSlot === 2 ? choice : game.rpsChoice2 ?? null;
  const round = game.rpsRound ?? 1;
  let score1 = game.rpsScore1 ?? 0;
  let score2 = game.rpsScore2 ?? 0;

  if (c1 && c2) {
    const roundWinner = resolveRpsRound(c1, c2);
    if (roundWinner === 1) score1 += 1;
    if (roundWinner === 2) score2 += 1;
    const matchWinner: 0 | 1 | 2 =
      score1 >= 2 ? 1 : score2 >= 2 ? 2 : 0;
    return {
      ...game,
      moveCount: game.moveCount + 1,
      rpsChoice1: null,
      rpsChoice2: null,
      rpsScore1: score1,
      rpsScore2: score2,
      rpsRound: matchWinner === 0 ? round + 1 : round,
      winner: matchWinner,
      rpsLastReveal: {
        round,
        choice1: c1,
        choice2: c2,
        winner: roundWinner,
      },
    };
  }

  return {
    ...game,
    moveCount: game.moveCount + 1,
    rpsChoice1: c1,
    rpsChoice2: c2,
    rpsLastReveal: null,
  };
}

export function pickDemoBotMove(
  game: DmTurnGameState,
  botSlot: 1 | 2
): DmTurnGameState | null {
  const humanSlot: 1 | 2 = botSlot === 1 ? 2 : 1;

  if (game.kind === 'tictactoe') {
    const empty = game.board
      .map((v, i) => (v === 0 ? i : -1))
      .filter((i) => i >= 0);
    if (empty.length === 0) return null;

    for (const idx of empty) {
      const test = [...game.board];
      test[idx] = botSlot;
      if (evaluateTicTacToeWinner(test).winner === botSlot) {
        return applyTicTacToeMove(game, botSlot, idx);
      }
    }
    for (const idx of empty) {
      const test = [...game.board];
      test[idx] = humanSlot;
      if (evaluateTicTacToeWinner(test).winner === humanSlot) {
        return applyTicTacToeMove(game, botSlot, idx);
      }
    }
    if (empty.includes(4)) return applyTicTacToeMove(game, botSlot, 4);
    const pick = empty[Math.floor(Math.random() * empty.length)];
    return applyTicTacToeMove(game, botSlot, pick);
  }

  if (game.kind === 'connect4') {
    const validCols = Array.from({ length: CONNECT4_COLS }, (_, c) => c).filter(
      (c) => findConnect4DropRow(game.board, c) >= 0
    );
    if (validCols.length === 0) return null;

    for (const col of validCols) {
      const row = findConnect4DropRow(game.board, col);
      const test = [...game.board];
      test[row * CONNECT4_COLS + col] = botSlot;
      if (evaluateConnect4Winner(test).winner === botSlot) {
        return applyConnect4Move(game, botSlot, col);
      }
    }
    for (const col of validCols) {
      const row = findConnect4DropRow(game.board, col);
      const test = [...game.board];
      test[row * CONNECT4_COLS + col] = humanSlot;
      if (evaluateConnect4Winner(test).winner === humanSlot) {
        return applyConnect4Move(game, botSlot, col);
      }
    }
    const ordered = [3, 2, 4, 1, 5, 0, 6].filter((c) => validCols.includes(c));
    const pool = ordered.slice(0, Math.min(3, ordered.length));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    return applyConnect4Move(game, botSlot, pick);
  }

  if (game.kind === 'rps') {
    const choices: RpsChoice[] = ['rock', 'paper', 'scissors'];
    const pick = choices[Math.floor(Math.random() * choices.length)];
    return applyRpsMove(game, botSlot, pick);
  }

  return null;
}

export function updateElevatorGameState(
  game: DmTurnGameState,
  nextElevator: ElevatorGameState,
  actingSlot: 1 | 2
): DmTurnGameState {
  const p1Score = nextElevator.p1.hp + nextElevator.p1.floorsCleared * 50;
  const p2Score = nextElevator.p2.hp + nextElevator.p2.floorsCleared * 50;
  let winner: 0 | 1 | 2 | 'draw' = 0;
  if (nextElevator.phase === 'escaped') {
    winner = nextElevator.p1.alive && nextElevator.p2.alive
      ? 'draw'
      : nextElevator.p1.alive
      ? 1
      : nextElevator.p2.alive
      ? 2
      : p1Score === p2Score
      ? 'draw'
      : p1Score > p2Score
      ? 1
      : 2;
  } else if (nextElevator.phase === 'failed') {
    winner = p1Score === p2Score ? 'draw' : p1Score > p2Score ? 1 : 2;
  }

  return {
    ...game,
    nextTurn: actingSlot === 1 ? 2 : 1,
    winner,
    moveCount: game.moveCount + 1,
    elevator: nextElevator,
  };
}

export function encodeDmGame(game: DmTurnGameState): string {
  return `${DM_GAME_PREFIX}${JSON.stringify(game)}`;
}

export function extractDmGameFromText(rawText?: string | null): {
  cleanText: string;
  dmGame?: DmTurnGameState;
} {
  const text = String(rawText || '').trim();
  if (!text) return { cleanText: '' };

  const prefixIdx = text.indexOf(DM_GAME_PREFIX);
  if (prefixIdx === -1) return { cleanText: text };

  const before = text.slice(0, prefixIdx).trim();
  const jsonPart = text.slice(prefixIdx + DM_GAME_PREFIX.length).trim();

  try {
    const parsed = JSON.parse(jsonPart) as Partial<DmTurnGameState>;
    if (
      !parsed ||
      typeof parsed.gameId !== 'string' ||
      (parsed.kind !== 'tictactoe' &&
        parsed.kind !== 'connect4' &&
        parsed.kind !== 'rps' &&
        parsed.kind !== 'elevator') ||
      typeof parsed.player1 !== 'string' ||
      typeof parsed.player2 !== 'string' ||
      !Array.isArray(parsed.board)
    ) {
      return { cleanText: text };
    }
    return {
      cleanText: before,
      dmGame: parsed as DmTurnGameState,
    };
  } catch {
    return { cleanText: text };
  }
}

export function getDmGameTitle(kind: DmTurnGameKind): string {
  if (kind === 'tictactoe') return 'Tic-Tac-Toe';
  if (kind === 'connect4') return 'Connect 4';
  if (kind === 'elevator') return 'The Scary Elevator';
  return 'Rock Paper Scissors';
}

export function getDmGamePreviewText(
  game: DmTurnGameState,
  viewerHandle?: string
): string {
  const title = getDmGameTitle(game.kind);
  if (game.kind === 'elevator') {
    const elev = game.elevator;
    if (!elev) return `${title} · Enter Elevator`;
    if (elev.phase === 'escaped') return `${title} · Escaped! (${elev.score} pts)`;
    if (elev.phase === 'failed') return `${title} · Lost on Floor ${elev.floor}`;
    if (elev.phase === 'lobby') return `${title} · Ready to enter`;
    return `${title} · Floor ${elev.floor}/${elev.maxFloors}`;
  }

  const viewerSlot = viewerHandle ? getPlayerSlot(game, viewerHandle) : null;
  if (game.winner === 'draw') return `${title} · Draw`;
  if (game.winner === 1 || game.winner === 2) {
    if (viewerSlot) {
      return game.winner === viewerSlot ? `${title} · You won!` : `${title} · Finished`;
    }
    return `${title} · Finished`;
  }
  if (game.kind === 'rps') {
    if (viewerSlot) {
      const picked = viewerSlot === 1 ? game.rpsChoice1 : game.rpsChoice2;
      return picked ? `${title} · Waiting on friend` : `${title} · Pick your move`;
    }
    return `${title} · Round ${game.rpsRound ?? 1}`;
  }
  if (viewerSlot) {
    return game.nextTurn === viewerSlot
      ? `${title} · Your turn`
      : `${title} · Waiting`;
  }
  return `${title} · Active`;
}
