import { useState } from 'react';
import {
  DoorClosed,
  Flashlight,
  Gamepad2,
  Handshake,
  Heart,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { DmTurnGameKind, DmTurnGameState, RpsChoice } from '../types/studio';
import {
  applyConnect4Move,
  applyRpsMove,
  applyTicTacToeMove,
  CONNECT4_COLS,
  CONNECT4_ROWS,
  createInitialElevatorState,
  ELEVATOR_MAX_FLOORS,
  findConnect4DropRow,
  getDmGameTitle,
  getPlayerSlot,
} from '../utils/dmGames';
import { ScaryElevatorGame } from './ScaryElevatorGame';

interface DmTurnGameCardProps {
  game: DmTurnGameState;
  currentUserHandle: string;
  partnerName: string;
  disabled?: boolean;
  isElevatorFullScreen?: boolean;
  onOpenElevatorFullScreen?: (gameId: string) => void;
  onCloseElevatorFullScreen?: () => void;
  onPlayMove: (nextState: DmTurnGameState) => void;
  onRematch?: (kind: DmTurnGameKind) => void;
}

const RPS_OPTIONS: { id: RpsChoice; emoji: string; label: string }[] = [
  { id: 'rock', emoji: '🪨', label: 'Rock' },
  { id: 'paper', emoji: '📄', label: 'Paper' },
  { id: 'scissors', emoji: '✂️', label: 'Scissors' },
];

export function DmTurnGameCard({
  game,
  currentUserHandle,
  partnerName,
  disabled = false,
  isElevatorFullScreen,
  onOpenElevatorFullScreen,
  onCloseElevatorFullScreen,
  onPlayMove,
  onRematch,
}: DmTurnGameCardProps) {
  const [localElevatorOpen, setLocalElevatorOpen] = useState(false);
  const mySlot = getPlayerSlot(game, currentUserHandle);
  const title = getDmGameTitle(game.kind);
  const isFinished = game.winner !== 0;
  const isElevator = game.kind === 'elevator';
  const elevatorState = isElevator
    ? game.elevator ?? createInitialElevatorState()
    : null;
  const elevatorModalOpen =
    isElevator && (isElevatorFullScreen ?? localElevatorOpen);

  const openElevator = () => {
    if (disabled) return;
    if (onOpenElevatorFullScreen) {
      onOpenElevatorFullScreen(game.gameId);
    } else {
      setLocalElevatorOpen(true);
    }
  };

  const closeElevator = () => {
    if (onCloseElevatorFullScreen) {
      onCloseElevatorFullScreen();
    } else {
      setLocalElevatorOpen(false);
    }
  };

  const isMyTurn =
    !isFinished &&
    mySlot !== null &&
    (isElevator
      ? true
      : game.kind === 'rps'
      ? !(mySlot === 1 ? game.rpsChoice1 : game.rpsChoice2)
      : game.nextTurn === mySlot);
  const isWaitingTurn = isElevator ? false : !isFinished && !isMyTurn;

  const statusText = (() => {
    if (isElevator && elevatorState) {
      if (elevatorState.phase === 'escaped') return 'Escaped!';
      if (elevatorState.phase === 'failed') return `Lost · Floor B${elevatorState.floor}`;
      return `Floor B${elevatorState.floor}/${elevatorState.maxFloors || ELEVATOR_MAX_FLOORS}`;
    }
    if (game.winner === 'draw') return 'Draw';
    if (game.winner === 1 || game.winner === 2) {
      if (mySlot) {
        return game.winner === mySlot ? 'You won!' : `${partnerName} won`;
      }
      return game.winner === 1 ? `@${game.player1} won` : `@${game.player2} won`;
    }
    if (game.kind === 'rps') {
      if (mySlot) {
        const picked = mySlot === 1 ? game.rpsChoice1 : game.rpsChoice2;
        return picked ? `Waiting for ${partnerName}…` : 'Pick your move';
      }
      return `Round ${game.rpsRound ?? 1}`;
    }
    if (mySlot) {
      return isMyTurn ? 'Your turn' : `${partnerName}'s turn`;
    }
    return `@${game.nextTurn === 1 ? game.player1 : game.player2}'s turn`;
  })();

  const handleTicTacToeClick = (idx: number) => {
    if (disabled || !mySlot || !isMyTurn) return;
    const next = applyTicTacToeMove(game, mySlot, idx);
    if (next) onPlayMove(next);
  };

  const handleConnect4Click = (col: number) => {
    if (disabled || !mySlot || !isMyTurn) return;
    const next = applyConnect4Move(game, mySlot, col);
    if (next) onPlayMove(next);
  };

  const handleRpsPick = (choice: RpsChoice) => {
    if (disabled || !mySlot || !isMyTurn) return;
    const next = applyRpsMove(game, mySlot, choice);
    if (next) onPlayMove(next);
  };

  const winSet = new Set(game.winningCells || []);

  return (
    <div
      className={`relative mt-1 w-full max-w-[296px] rounded-2xl border border-b-[3px] overflow-hidden transition-[transform,opacity,filter] duration-180 ${
        isWaitingTurn ? 'opacity-65 grayscale-[75%]' : ''
      }`}
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        borderBottomColor: isMyTurn
          ? 'color-mix(in srgb, var(--studio-accent) 40%, var(--studio-border))'
          : 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
        color: 'var(--studio-ink)',
      }}
      data-testid={`dm-turn-game-${game.kind}`}
      data-game-id={game.gameId}
      data-waiting-turn={isWaitingTurn ? 'true' : 'false'}
    >
      {/* Header */}
      <div
        className="px-3.5 py-2 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold min-w-0">
          {isElevator ? (
            <DoorClosed size={13} style={{ color: 'var(--studio-accent)' }} className="shrink-0" />
          ) : (
            <Gamepad2 size={13} style={{ color: 'var(--studio-accent)' }} className="shrink-0" />
          )}
          <span className="truncate">{title}</span>
        </div>
        <span
          className="text-[11px] font-mono-tabular font-semibold shrink-0 inline-flex items-center gap-1"
          style={{
            color:
              elevatorState?.phase === 'escaped' || game.winner === mySlot
                ? '#16a34a'
                : elevatorState?.phase === 'failed'
                ? '#e05252'
                : isMyTurn
                ? 'var(--studio-accent)'
                : 'var(--studio-ink-muted)',
          }}
        >
          {(game.winner === 1 || game.winner === 2 || elevatorState?.phase === 'escaped') && (
            <Trophy size={11} />
          )}
          <span>{statusText}</span>
        </span>
      </div>

      {/* Board Body */}
      <div className="p-3">
        {isElevator && elevatorState && (
          <div className="space-y-2.5">
            <div
              className="rounded-xl border p-2.5 space-y-2 bg-[#121015] text-stone-100 border-stone-800"
            >
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-amber-300">
                <span>
                  B{elevatorState.floor} / B{elevatorState.maxFloors || ELEVATOR_MAX_FLOORS}
                </span>
                <span>Score {elevatorState.score}</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums">
                <div className="px-2 py-1 rounded-lg bg-black/45 border border-stone-800 flex items-center justify-between gap-1">
                  <span className="truncate text-stone-300">@{game.player1}</span>
                  <span className="inline-flex items-center gap-0.5 text-rose-400 shrink-0">
                    <Heart size={10} />
                    {elevatorState.p1.alive ? elevatorState.p1.hp : 'DOWN'}
                  </span>
                </div>
                <div className="px-2 py-1 rounded-lg bg-black/45 border border-stone-800 flex items-center justify-between gap-1">
                  <span className="truncate text-stone-300">@{game.player2}</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-300 shrink-0">
                    <Flashlight size={10} />
                    {elevatorState.p2.alive ? elevatorState.p2.hp : 'DOWN'}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-stone-300 leading-snug line-clamp-2">
                {elevatorState.lastEvent}
              </p>
            </div>

            {elevatorState.phase === 'escaped' || elevatorState.phase === 'failed' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={openElevator}
                  className="flex-1 py-1.5 px-2.5 rounded-xl border border-b-[2px] text-xs font-semibold cursor-pointer hover:opacity-85 transition-[transform,opacity] duration-100 active:translate-y-[1px] active:border-b"
                  style={{
                    borderColor: 'var(--studio-border)',
                    borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 20%, var(--studio-border))',
                    backgroundColor: 'var(--studio-surface-muted)',
                  }}
                >
                  View Outcome
                </button>
                {onRematch && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRematch('elevator')}
                    className="flex-1 py-1.5 px-2.5 rounded-xl border border-b-[2px] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer hover:brightness-110 transition-[transform,filter] duration-100 active:translate-y-[1px] active:border-b"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      borderColor: 'color-mix(in srgb, var(--studio-accent) 76%, black)',
                      color: 'var(--studio-accent-ink)',
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>Play Again</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={disabled}
                onClick={openElevator}
                className="w-full py-2 px-3 rounded-xl border border-b-[2px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 transition-[transform,filter] duration-100 active:translate-y-[1px] active:border-b"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  borderColor: 'color-mix(in srgb, var(--studio-accent) 76%, black)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                <Play size={13} />
                <span>
                  {elevatorState.phase === 'playing' && elevatorState.floor > 1
                    ? `Continue Floor B${elevatorState.floor}`
                    : 'Enter Elevator'}
                </span>
              </button>
            )}
          </div>
        )}

        {game.kind === 'tictactoe' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5 max-w-[198px] mx-auto">
              {game.board.map((cell, idx) => {
                const isWinCell = winSet.has(idx);
                const canClick = !disabled && isMyTurn && cell === 0;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canClick}
                    onClick={() => handleTicTacToeClick(idx)}
                    aria-label={`Tic-Tac-Toe cell ${idx + 1}`}
                    className={`aspect-square rounded-xl border font-display text-xl font-bold flex items-center justify-center studio-smooth ${
                      canClick ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                    }`}
                    style={{
                      borderColor: isWinCell
                        ? 'var(--studio-accent)'
                        : 'var(--studio-border)',
                      backgroundColor: isWinCell
                        ? 'color-mix(in srgb, var(--studio-accent) 14%, var(--studio-surface))'
                        : 'var(--studio-surface-muted)',
                      color:
                        cell === 1
                          ? 'var(--studio-accent)'
                          : cell === 2
                          ? '#2563EB'
                          : 'transparent',
                    }}
                  >
                    {cell === 1 ? 'X' : cell === 2 ? 'O' : ''}
                  </button>
                );
              })}
            </div>
            <div
              className="flex items-center justify-between text-[11px] font-mono-tabular px-1"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              <span>
                <strong style={{ color: 'var(--studio-accent)' }}>X</strong> @{game.player1}
              </span>
              <span>
                <strong className="text-[#2563EB]">O</strong> @{game.player2}
              </span>
            </div>
          </div>
        )}

        {game.kind === 'connect4' && (
          <div className="space-y-2">
            <div
              className="grid grid-cols-7 gap-1 p-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              {Array.from({ length: CONNECT4_ROWS * CONNECT4_COLS }, (_, idx) => {
                const col = idx % CONNECT4_COLS;
                const cell = game.board[idx];
                const isWinCell = winSet.has(idx);
                const dropRow = findConnect4DropRow(game.board, col);
                const canDrop = !disabled && isMyTurn && dropRow >= 0;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canDrop}
                    onClick={() => handleConnect4Click(col)}
                    aria-label={`Connect 4 column ${col + 1}`}
                    className={`aspect-square rounded-full border flex items-center justify-center studio-smooth ${
                      canDrop ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                    }`}
                    style={{
                      borderColor: isWinCell
                        ? 'var(--studio-ink)'
                        : 'var(--studio-border)',
                      borderWidth: isWinCell ? 2 : 1,
                      backgroundColor:
                        cell === 1
                          ? 'var(--studio-accent)'
                          : cell === 2
                          ? '#F59E0B'
                          : 'var(--studio-surface)',
                    }}
                  />
                );
              })}
            </div>
            <div
              className="flex items-center justify-between text-[11px] font-mono-tabular px-0.5"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: 'var(--studio-accent)' }}
                />
                @{game.player1}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full inline-block bg-[#F59E0B]" />
                @{game.player2}
              </span>
            </div>
          </div>
        )}

        {game.kind === 'rps' && (
          <div className="space-y-2.5">
            <div
              className="flex items-center justify-between text-xs font-mono-tabular px-1"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              <span>
                @{game.player1}{' '}
                <strong style={{ color: 'var(--studio-ink)' }}>
                  {game.rpsScore1 ?? 0}
                </strong>
              </span>
              <span>First to 2</span>
              <span>
                <strong style={{ color: 'var(--studio-ink)' }}>
                  {game.rpsScore2 ?? 0}
                </strong>{' '}
                @{game.player2}
              </span>
            </div>

            {game.rpsLastReveal && (
              <div
                className="px-2.5 py-2 rounded-xl border text-center text-xs space-y-0.5"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="text-base leading-none flex items-center justify-center gap-3 py-0.5">
                  <span>
                    {RPS_OPTIONS.find((o) => o.id === game.rpsLastReveal?.choice1)?.emoji}
                  </span>
                  <span
                    className="text-[10px] font-mono-tabular"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    vs
                  </span>
                  <span>
                    {RPS_OPTIONS.find((o) => o.id === game.rpsLastReveal?.choice2)?.emoji}
                  </span>
                </div>
                <div
                  className="text-[11px] font-medium"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  Round {game.rpsLastReveal.round}:{' '}
                  {game.rpsLastReveal.winner === 'draw'
                    ? 'Tie'
                    : `@${
                        game.rpsLastReveal.winner === 1 ? game.player1 : game.player2
                      } took the round`}
                </div>
              </div>
            )}

            {!isFinished && mySlot && (
              <div className="grid grid-cols-3 gap-1.5">
                {RPS_OPTIONS.map((opt) => {
                  const myCurrentPick =
                    mySlot === 1 ? game.rpsChoice1 : game.rpsChoice2;
                  const chosen = myCurrentPick === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled || Boolean(myCurrentPick)}
                      onClick={() => handleRpsPick(opt.id)}
                      className="py-2 px-1.5 rounded-xl border text-center studio-smooth cursor-pointer disabled:opacity-55 disabled:cursor-default hover:opacity-85"
                      style={{
                        borderColor: chosen
                          ? 'var(--studio-accent)'
                          : 'var(--studio-border)',
                        backgroundColor: chosen
                          ? 'var(--studio-accent)'
                          : 'var(--studio-surface-muted)',
                        color: chosen
                          ? 'var(--studio-accent-ink)'
                          : 'var(--studio-ink)',
                      }}
                    >
                      <div className="text-lg leading-none">{opt.emoji}</div>
                      <div className="text-[10px] font-semibold mt-1">{opt.label}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {isWaitingTurn && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-black/25"
        />
      )}

      {isFinished && !isElevator && (
        <div
          data-testid="dm-game-finished-overlay"
          className="absolute inset-0 z-10 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center text-white animate-modal-enter"
        >
          {(() => {
            const didIWin = Boolean(mySlot && game.winner === mySlot);
            const isDraw = game.winner === 'draw';
            const winnerText = isDraw
              ? "It's a draw!"
              : didIWin
              ? 'You won!'
              : mySlot
              ? `${partnerName} won`
              : game.winner === 1
              ? `@${game.player1} won`
              : `@${game.player2} won`;
            const subtitleText = isDraw
              ? 'Close match'
              : didIWin
              ? `Beat ${partnerName}`
              : 'Better luck next round';

            return (
              <div className="flex flex-col items-center gap-2.5 max-w-[220px]">
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center shadow-lg ${
                    didIWin
                      ? 'bg-amber-400/20 border-amber-300/45 text-amber-300'
                      : isDraw
                      ? 'bg-white/15 border-white/25 text-white/90'
                      : 'bg-white/10 border-white/20 text-white/75'
                  }`}
                >
                  {isDraw ? <Handshake size={22} /> : <Trophy size={24} />}
                </div>
                <div className="space-y-0.5">
                  <div className="font-display text-lg font-bold tracking-tight text-white leading-tight">
                    {winnerText}
                  </div>
                  <div className="text-[11px] font-medium text-white/70">
                    {subtitleText}
                  </div>
                </div>
                {onRematch && (
                  <button
                    type="button"
                    onClick={() => onRematch(game.kind)}
                    className="mt-1 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold shadow-md studio-smooth cursor-pointer hover:brightness-110"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      color: 'var(--studio-accent-ink)',
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>Rematch</span>
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {isElevator && elevatorModalOpen && (
        <ScaryElevatorGame
          game={game}
          currentUserHandle={currentUserHandle}
          partnerName={partnerName}
          onSyncGame={onPlayMove}
          onRematch={() => {
            closeElevator();
            onRematch?.('elevator');
          }}
          onClose={closeElevator}
        />
      )}
    </div>
  );
}
