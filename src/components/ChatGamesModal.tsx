import { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, RotateCcw, X } from 'lucide-react';
import type { ChatGameData, SoloGameId } from '../types/studio';

const WYR_PROMPTS: [string, string][] = [
  ['Always be 10 minutes late', 'Always be 20 minutes early'],
  ['Give up music forever', 'Give up movies forever'],
  ['Have no phone for a month', 'Have no internet for a month'],
  ['Only eat sweet food forever', 'Only eat savory food forever'],
  ['Be able to fly', 'Be able to be invisible'],
  ['Live in the past', 'Live in the future'],
  ['Have unlimited money', 'Have unlimited time'],
  ['Never have to sleep', 'Always wake up feeling 100% rested'],
];

const WORD_SEEDS = [
  'sunshine',
  'ocean',
  'chaos',
  'dream',
  'fire',
  'ghost',
  'neon',
  'storm',
  'vintage',
  'cosmic',
];

const EMOJI_SEEDS = ['🌙', '🔥', '🌊', '✨', '🎭', '🌈', '🦋', '⚡', '🌸', '🎪'];

export function ChatGamePickerPopover({
  open,
  onClose,
  onSendChatGame,
  onOpenSoloGame,
}: {
  open: boolean;
  onClose: () => void;
  onSendChatGame: (gameData: ChatGameData) => void;
  onOpenSoloGame: (gameId: SoloGameId) => void;
}) {
  if (!open) return null;

  const triggerChatGame = (kind: ChatGameData['gameType']) => {
    if (kind === 'wyr') {
      const pair = WYR_PROMPTS[Math.floor(Math.random() * WYR_PROMPTS.length)];
      onSendChatGame({
        gameType: 'wyr',
        prompt: 'Would you rather…',
        optionA: pair[0],
        optionB: pair[1],
      });
    } else if (kind === 'word') {
      const seed = WORD_SEEDS[Math.floor(Math.random() * WORD_SEEDS.length)];
      onSendChatGame({
        gameType: 'word',
        prompt: `Word association — start with: "${seed}"`,
      });
    } else {
      const seed = EMOJI_SEEDS[Math.floor(Math.random() * EMOJI_SEEDS.length)];
      onSendChatGame({
        gameType: 'emoji',
        prompt: `Emoji story — add one emoji each: ${seed}`,
      });
    }
    onClose();
  };

  return (
    <div
      className="w-full sm:w-[320px] rounded-2xl border shadow-xl overflow-hidden"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
    >
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Gamepad2 size={14} style={{ color: 'var(--studio-accent)' }} />
          <span>Mini-Games</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close games menu"
          className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-3 space-y-3 max-h-80 overflow-y-auto studio-scrollbar">
        <div className="space-y-1">
          <div
            className="px-1 text-[10px] font-mono-tabular uppercase tracking-wider font-semibold"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            Play Together in Chat
          </div>
          {(
            [
              {
                id: 'wyr',
                icon: '🤔',
                name: 'Would You Rather',
                desc: 'Pick between two options',
              },
              {
                id: 'word',
                icon: '💬',
                name: 'Word Association',
                desc: 'Start a word chain',
              },
              {
                id: 'emoji',
                icon: '✨',
                name: 'Emoji Story',
                desc: 'Build a story one emoji at a time',
              },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => triggerChatGame(g.id)}
              className="w-full p-2 rounded-xl flex items-center gap-2.5 text-left studio-smooth cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--studio-surface-muted)' }}
            >
              <span className="text-base leading-none">{g.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold">{g.name}</span>
                <span
                  className="block text-[11px]"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {g.desc}
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <div
            className="px-1 text-[10px] font-mono-tabular uppercase tracking-wider font-semibold"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            Solo Mini-Games
          </div>
          {(
            [
              {
                id: 'snake',
                icon: '🐍',
                name: 'Snake',
                desc: 'Classic — arrow keys or D-pad',
              },
              {
                id: 'memory',
                icon: '🃏',
                name: 'Memory Match',
                desc: 'Find all 8 pairs',
              },
              {
                id: 'reaction',
                icon: '⚡',
                name: 'Reaction Time',
                desc: 'Tap the instant it turns green',
              },
              {
                id: 'scramble',
                icon: '🔤',
                name: 'Word Scramble',
                desc: 'Unscramble the word',
              },
              {
                id: 'typing',
                icon: '⌨️',
                name: 'Typing Test',
                desc: 'Check your WPM speed',
              },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                onClose();
                onOpenSoloGame(g.id);
              }}
              className="w-full p-2 rounded-xl flex items-center gap-2.5 text-left studio-smooth cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--studio-surface-muted)' }}
            >
              <span className="text-base leading-none">{g.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold">{g.name}</span>
                <span
                  className="block text-[11px]"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {g.desc}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const SOLO_TITLES: Record<SoloGameId, string> = {
  snake: '🐍 Snake',
  memory: '🃏 Memory Match',
  reaction: '⚡ Reaction Time',
  scramble: '🔤 Word Scramble',
  typing: '⌨️ Typing Test',
};

export function SoloGameModal({
  gameId,
  onClose,
}: {
  gameId: SoloGameId | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!gameId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameId, onClose]);

  if (!gameId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={SOLO_TITLES[gameId]}
    >
      <div
        className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--studio-surface-muted)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <h3 className="font-display text-sm font-bold">{SOLO_TITLES[gameId]}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mini-game"
            className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4">
          {gameId === 'snake' && <SnakeGame />}
          {gameId === 'memory' && <MemoryGame />}
          {gameId === 'reaction' && <ReactionGame />}
          {gameId === 'scramble' && <ScrambleGame />}
          {gameId === 'typing' && <TypingGame />}
        </div>
      </div>
    </div>
  );
}

function SnakeGame() {
  const COLS = 20;
  const ROWS = 20;
  const CELL = 16;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snakeRef = useRef<{ x: number; y: number }[]>([]);
  const foodRef = useRef<{ x: number; y: number }>({ x: 14, y: 10 });
  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const nextDirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);

  const randomFood = useCallback((snake: { x: number; y: number }[]) => {
    let p: { x: number; y: number };
    do {
      p = {
        x: Math.floor(Math.random() * COLS),
        y: Math.floor(Math.random() * ROWS),
      };
    } while (snake.some((s) => s.x === p.x && s.y === p.y));
    return p;
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const food = foodRef.current;
    ctx.fillStyle = '#e05252';
    ctx.beginPath();
    ctx.arc(
      food.x * CELL + CELL / 2,
      food.y * CELL + CELL / 2,
      CELL / 2 - 2,
      0,
      Math.PI * 2
    );
    ctx.fill();

    snakeRef.current.forEach((s, i) => {
      ctx.fillStyle = i === 0 ? '#16a34a' : '#22c55e';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, CELL - 2, 3);
      } else {
        ctx.rect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, CELL - 2);
      }
      ctx.fill();
    });
  }, []);

  const startGame = useCallback(() => {
    const initSnake = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    snakeRef.current = initSnake;
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    foodRef.current = randomFood(initSnake);
    setScore(0);
    setGameOver(false);
    setRunning(true);
    draw();
  }, [draw, randomFood]);

  useEffect(() => {
    snakeRef.current = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    draw();
  }, [draw]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const map: Record<string, { x: number; y: number }> = {
        ArrowUp: { x: 0, y: -1 },
        w: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        s: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        a: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        d: { x: 1, y: 0 },
      };
      const nd = map[e.key];
      if (!nd) return;
      if (e.key.startsWith('Arrow')) e.preventDefault();
      if (nd.x !== -dirRef.current.x || nd.y !== -dirRef.current.y) {
        nextDirRef.current = nd;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      dirRef.current = nextDirRef.current;
      const head = {
        x: snakeRef.current[0].x + dirRef.current.x,
        y: snakeRef.current[0].y + dirRef.current.y,
      };
      if (
        head.x < 0 ||
        head.x >= COLS ||
        head.y < 0 ||
        head.y >= ROWS ||
        snakeRef.current.some((s) => s.x === head.x && s.y === head.y)
      ) {
        setRunning(false);
        setGameOver(true);
        return;
      }
      const next = [head, ...snakeRef.current];
      if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
        snakeRef.current = next;
        foodRef.current = randomFood(next);
        setScore((prev) => {
          const updated = prev + 1;
          setBest((b) => Math.max(b, updated));
          return updated;
        });
      } else {
        next.pop();
        snakeRef.current = next;
      }
      draw();
    }, 120);
    return () => window.clearInterval(timer);
  }, [draw, randomFood, running]);

  const setDir = (nd: { x: number; y: number }) => {
    if (nd.x !== -dirRef.current.x || nd.y !== -dirRef.current.y) {
      nextDirRef.current = nd;
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-mono-tabular">
        <span>
          Score <strong>{score}</strong> · Best <strong>{best}</strong>
        </span>
        <button
          type="button"
          onClick={startGame}
          className="px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer"
          style={{
            borderColor: 'var(--studio-border)',
            backgroundColor: 'var(--studio-surface-muted)',
          }}
        >
          {running ? 'Restart' : gameOver ? 'Play Again' : 'Start'}
        </button>
      </div>

      <div className="relative flex justify-center">
        <canvas
          ref={canvasRef}
          width={COLS * CELL}
          height={ROWS * CELL}
          className="rounded-xl border max-w-full"
          style={{
            backgroundColor: 'var(--studio-surface-muted)',
            borderColor: 'var(--studio-border)',
          }}
        />
        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-black/50 text-white">
            <div className="font-display text-lg font-bold">Game Over</div>
            <div className="text-xs font-mono-tabular">Score: {score}</div>
            <button
              type="button"
              onClick={startGame}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              Play Again
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => setDir({ x: 0, y: -1 })}
          aria-label="Up"
          className="w-9 h-8 rounded-lg border text-xs cursor-pointer"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          ▲
        </button>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setDir({ x: -1, y: 0 })}
            aria-label="Left"
            className="w-9 h-8 rounded-lg border text-xs cursor-pointer"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            ◄
          </button>
          <button
            type="button"
            onClick={() => setDir({ x: 0, y: 1 })}
            aria-label="Down"
            className="w-9 h-8 rounded-lg border text-xs cursor-pointer"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            ▼
          </button>
          <button
            type="button"
            onClick={() => setDir({ x: 1, y: 0 })}
            aria-label="Right"
            className="w-9 h-8 rounded-lg border text-xs cursor-pointer"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            ►
          </button>
        </div>
      </div>
    </div>
  );
}

const MEMORY_EMOJIS = ['🌙', '🔥', '🎸', '🌊', '🦋', '🍓', '⚡', '🌸'];

function createMemoryDeck() {
  return [...MEMORY_EMOJIS, ...MEMORY_EMOJIS]
    .map((emoji, idx) => ({ emoji, sort: Math.random(), id: idx }))
    .sort((a, b) => a.sort - b.sort)
    .map((item, i) => ({
      id: i,
      emoji: item.emoji,
      flipped: false,
      matched: false,
    }));
}

function MemoryGame() {
  const [cards, setCards] = useState(createMemoryDeck);
  const [flippedIds, setFlippedIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);

  const remainingPairs =
    MEMORY_EMOJIS.length - cards.filter((c) => c.matched).length / 2;

  const reset = () => {
    setCards(createMemoryDeck());
    setFlippedIds([]);
    setMoves(0);
  };

  const handleFlip = (id: number) => {
    if (flippedIds.length >= 2) return;
    const target = cards.find((c) => c.id === id);
    if (!target || target.flipped || target.matched) return;

    const nextFlipped = [...flippedIds, id];
    const updated = cards.map((c) => (c.id === id ? { ...c, flipped: true } : c));
    setCards(updated);
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const [aId, bId] = nextFlipped;
      const a = updated.find((c) => c.id === aId);
      const b = updated.find((c) => c.id === bId);
      if (a && b && a.emoji === b.emoji) {
        setCards((prev) =>
          prev.map((c) =>
            c.id === aId || c.id === bId ? { ...c, matched: true } : c
          )
        );
        setFlippedIds([]);
      } else {
        window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) =>
              c.id === aId || c.id === bId ? { ...c, flipped: false } : c
            )
          );
          setFlippedIds([]);
        }, 700);
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-mono-tabular">
        <span>
          Moves <strong>{moves}</strong> · Left <strong>{remainingPairs}</strong>
        </span>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <RotateCcw size={12} />
          <span>Restart</span>
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 max-w-[300px] mx-auto">
        {cards.map((card) => {
          const shown = card.flipped || card.matched;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleFlip(card.id)}
              className="aspect-square rounded-xl border text-2xl flex items-center justify-center cursor-pointer studio-smooth"
              style={{
                borderColor: card.matched
                  ? '#10b981'
                  : 'var(--studio-border)',
                backgroundColor: card.matched
                  ? 'rgba(16, 185, 129, 0.14)'
                  : shown
                  ? 'var(--studio-surface)'
                  : 'var(--studio-surface-muted)',
              }}
            >
              {shown ? card.emoji : ''}
            </button>
          );
        })}
      </div>

      {remainingPairs === 0 && (
        <div className="text-center text-xs font-semibold pt-1">
          Cleared in {moves} moves!
        </div>
      )}
    </div>
  );
}

function ReactionGame() {
  const [phase, setPhase] = useState<'idle' | 'wait' | 'ready' | 'early'>('idle');
  const [results, setResults] = useState<number[]>([]);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const reset = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPhase('idle');
    setResults([]);
  };

  const handleBoxClick = () => {
    if (phase === 'idle' || phase === 'early') {
      if (results.length >= 5) {
        setResults([]);
      }
      setPhase('wait');
      const delay = 1300 + Math.random() * 2600;
      timerRef.current = window.setTimeout(() => {
        startRef.current = performance.now();
        setPhase('ready');
      }, delay);
    } else if (phase === 'wait') {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setPhase('early');
    } else if (phase === 'ready') {
      const rt = Math.round(performance.now() - startRef.current);
      setResults((prev) => [...prev, rt]);
      setPhase('idle');
    }
  };

  const avg =
    results.length > 0
      ? Math.round(results.reduce((a, b) => a + b, 0) / results.length)
      : 0;
  const best = results.length > 0 ? Math.min(...results) : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-mono-tabular">
        <span>Round {results.length} / 5</span>
        <button
          type="button"
          onClick={reset}
          className="px-2.5 py-1 rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          Reset
        </button>
      </div>

      <button
        type="button"
        onClick={handleBoxClick}
        className="w-full h-44 rounded-2xl border font-display text-base font-bold cursor-pointer studio-smooth select-none"
        style={{
          borderColor: 'var(--studio-border)',
          backgroundColor:
            phase === 'wait'
              ? '#e05252'
              : phase === 'ready'
              ? '#16a34a'
              : 'var(--studio-surface-muted)',
          color:
            phase === 'wait' || phase === 'ready' ? '#ffffff' : 'var(--studio-ink)',
        }}
      >
        {phase === 'wait'
          ? 'Wait for green…'
          : phase === 'ready'
          ? 'TAP NOW!'
          : phase === 'early'
          ? 'Too early! Tap to retry'
          : results.length >= 5
          ? `Done! Avg ${avg}ms · Tap to replay`
          : results.length > 0
          ? `${results[results.length - 1]}ms — Tap for next round`
          : 'Tap to start'}
      </button>

      {results.length > 0 && (
        <div
          className="text-xs font-mono-tabular text-center space-y-1"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          <div>{results.map((r, i) => `R${i + 1}: ${r}ms`).join(' · ')}</div>
          <div>
            Avg <strong>{avg}ms</strong> · Best <strong>{best}ms</strong>
          </div>
        </div>
      )}
    </div>
  );
}

const SCRAMBLE_WORDS = [
  { word: 'writing', hint: 'what you do here' },
  { word: 'progress', hint: 'this studio' },
  { word: 'journal', hint: 'daily practice' },
  { word: 'chapter', hint: 'part of a story' },
  { word: 'curious', hint: 'a great quality' },
  { word: 'horizon', hint: 'sky meets earth' },
  { word: 'mystery', hint: 'a whodunit' },
  { word: 'library', hint: 'books live here' },
];

function scrambleWord(word: string): string {
  const letters = word.split('');
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  const out = letters.join('');
  return out === word ? scrambleWord(word) : out;
}

function ScrambleGame() {
  const [entry, setEntry] = useState(
    () => SCRAMBLE_WORDS[Math.floor(Math.random() * SCRAMBLE_WORDS.length)]
  );
  const [scrambled, setScrambled] = useState(() => scrambleWord(entry.word));
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [streak, setStreak] = useState(0);
  const [solved, setSolved] = useState(0);
  const [status, setStatus] = useState<'playing' | 'correct' | 'wrong'>('playing');

  const nextWord = useCallback(() => {
    const next = SCRAMBLE_WORDS[Math.floor(Math.random() * SCRAMBLE_WORDS.length)];
    setEntry(next);
    setScrambled(scrambleWord(next.word));
    setPickedIndices([]);
    setStatus('playing');
  }, []);

  const pickLetter = (idx: number) => {
    if (status !== 'playing' || pickedIndices.includes(idx)) return;
    const nextPicked = [...pickedIndices, idx];
    setPickedIndices(nextPicked);

    if (nextPicked.length === entry.word.length) {
      const guess = nextPicked.map((i) => scrambled[i]).join('');
      if (guess === entry.word) {
        setStatus('correct');
        setStreak((s) => s + 1);
        setSolved((t) => t + 1);
        window.setTimeout(nextWord, 650);
      } else {
        setStatus('wrong');
        setStreak(0);
        window.setTimeout(() => {
          setPickedIndices([]);
          setStatus('playing');
        }, 550);
      }
    }
  };

  return (
    <div className="space-y-4 text-center">
      <div className="flex items-center justify-between text-xs font-mono-tabular">
        <span>
          Streak <strong>{streak}</strong> · Solved <strong>{solved}</strong>
        </span>
        <button
          type="button"
          onClick={() => {
            setStreak(0);
            nextWord();
          }}
          className="px-2.5 py-1 rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          Skip
        </button>
      </div>

      <div
        className="text-xs font-mono-tabular uppercase tracking-wider"
        style={{ color: 'var(--studio-ink-muted)' }}
      >
        Hint: {entry.hint}
      </div>

      <div className="flex justify-center gap-1.5 flex-wrap">
        {entry.word.split('').map((_, i) => {
          const char = pickedIndices[i] !== undefined ? scrambled[pickedIndices[i]] : '';
          return (
            <button
              key={i}
              type="button"
              onClick={() => {
                if (status === 'playing' && i < pickedIndices.length) {
                  setPickedIndices((prev) => prev.slice(0, i));
                }
              }}
              className="w-8 h-10 border-b-2 font-mono-tabular font-bold text-base flex items-center justify-center cursor-pointer"
              style={{
                borderColor:
                  status === 'correct'
                    ? '#16a34a'
                    : status === 'wrong'
                    ? '#e05252'
                    : 'var(--studio-ink)',
                color:
                  status === 'correct'
                    ? '#16a34a'
                    : status === 'wrong'
                    ? '#e05252'
                    : 'var(--studio-ink)',
              }}
            >
              {char}
            </button>
          );
        })}
      </div>

      <div className="flex justify-center gap-1.5 flex-wrap">
        {scrambled.split('').map((ch, idx) => {
          const used = pickedIndices.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={used}
              onClick={() => pickLetter(idx)}
              className="w-9 h-10 rounded-lg border font-mono-tabular text-sm font-semibold cursor-pointer disabled:opacity-30"
              style={{
                borderColor: 'var(--studio-border)',
                backgroundColor: 'var(--studio-surface-muted)',
              }}
            >
              {ch}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const TYPING_QUOTES = [
  'The first draft is just you telling yourself the story.',
  'Write what should not be forgotten.',
  'A writer only begins a book. A reader finishes it.',
  'Writing is the painting of the voice.',
  'One day I will find the right words, and they will be simple.',
  'Not all those who wander are lost.',
];

function TypingGame() {
  const [quote, setQuote] = useState(
    () => TYPING_QUOTES[Math.floor(Math.random() * TYPING_QUOTES.length)]
  );
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!startedAt || finished) return;
    const t = window.setInterval(() => {
      setElapsedSec(Math.max(1, Math.floor((Date.now() - startedAt) / 1000)));
    }, 250);
    return () => window.clearInterval(t);
  }, [startedAt, finished]);

  const reset = () => {
    setQuote(TYPING_QUOTES[Math.floor(Math.random() * TYPING_QUOTES.length)]);
    setTyped('');
    setStartedAt(null);
    setElapsedSec(0);
    setFinished(false);
  };

  const handleChange = (val: string) => {
    if (finished) return;
    if (!startedAt && val.length > 0) {
      setStartedAt(Date.now());
      setElapsedSec(1);
    }
    const capped = val.slice(0, quote.length);
    setTyped(capped);
    if (capped.length >= quote.length) {
      setFinished(true);
    }
  };

  let errors = 0;
  for (let i = 0; i < typed.length; i++) {
    if (typed[i] !== quote[i]) errors++;
  }
  const wpm =
    elapsedSec > 0 ? Math.round(typed.length / 5 / (elapsedSec / 60)) : 0;
  const accuracy =
    typed.length > 0
      ? Math.max(0, Math.round(((typed.length - errors) / typed.length) * 100))
      : 100;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-mono-tabular">
        <span>
          WPM <strong>{wpm}</strong> · Acc <strong>{accuracy}%</strong> ·{' '}
          <strong>{elapsedSec}s</strong>
        </span>
        <button
          type="button"
          onClick={reset}
          className="px-2.5 py-1 rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          New Quote
        </button>
      </div>

      <div
        className="p-3.5 rounded-xl border font-mono-tabular text-sm leading-relaxed select-none"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {quote.split('').map((ch, idx) => {
          const isTyped = idx < typed.length;
          const isCurrent = idx === typed.length;
          const wrong = isTyped && typed[idx] !== ch;
          return (
            <span
              key={idx}
              style={{
                color: wrong
                  ? '#e05252'
                  : isTyped
                  ? 'var(--studio-ink)'
                  : 'var(--studio-ink-muted)',
                textDecoration: wrong ? 'underline' : undefined,
                borderLeft: isCurrent ? '2px solid var(--studio-accent)' : undefined,
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>

      <input
        type="text"
        value={typed}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Start typing the quote above…"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        className="w-full px-3 py-2 rounded-xl border text-xs font-mono-tabular bg-transparent focus:outline-none"
        style={{ borderColor: 'var(--studio-border)' }}
      />

      {finished && (
        <div className="text-center text-xs font-semibold">
          Finished at {wpm} WPM with {accuracy}% accuracy!
        </div>
      )}
    </div>
  );
}
