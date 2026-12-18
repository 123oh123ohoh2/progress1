import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Pause, Play, RefreshCw, Send, SmilePlus, Users, X } from 'lucide-react';
import type {
  MakerProfile,
  WatchChatMessage,
  WatchSessionItem,
} from '../types/studio';
import { formatTimecode } from '../utils/studioLogic';
import { MakerAvatar } from './MakerAvatar';
import { StickerPicker } from './StickerPicker';

interface WatchTogetherViewProps {
  sessions: WatchSessionItem[];
  messages: WatchChatMessage[];
  onlineMakers: MakerProfile[];
  currentUserId?: string;
  onSendChat: (text: string, stickerUrl?: string) => void;
}

interface FloatingReaction {
  id: string;
  emoji?: string;
  stickerUrl?: string;
  leftPct: number;
}

const STAGE_CAT_REACTIONS = [
  { label: 'Shark Cat', url: '/assets/aistudio/sharkcat_f2075640.png' },
  { label: 'Vibe Dance', url: '/assets/aistudio/charles_589c50d6.png' },
  { label: 'Mwah', url: '/assets/aistudio/mwa_f0166b94.png' },
  { label: 'Wave Hi', url: '/assets/aistudio/hi_31bfce5e.png' },
];

export function WatchTogetherView({
  sessions,
  messages,
  onlineMakers,
  currentUserId = 'me',
  onSendChat,
}: WatchTogetherViewProps) {
  const [activeId, setActiveId] = useState(sessions[0].id);
  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(42);
  const [chatInput, setChatInput] = useState('');
  const [chatSticker, setChatSticker] = useState<string | undefined>(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [floating, setFloating] = useState<FloatingReaction[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(isPlaying);
  const elapsedRef = useRef(elapsedSec);
  const activeSession = sessions.find((s) => s.id === activeId) ?? sessions[0];
  const sessionRef = useRef(activeSession);

  playingRef.current = isPlaying;
  elapsedRef.current = elapsedSec;
  sessionRef.current = activeSession;

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) =>
        prev + 1 >= activeSession.durationSec ? 0 : prev + 1
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeSession.durationSec]);

  // Smooth procedural visual broadcast renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const renderFrame = () => {
      const width = canvas.width;
      const height = canvas.height;
      const s = sessionRef.current;
      if (playingRef.current) {
        phase += 0.025;
      }

      ctx.fillStyle = '#121316';
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural grid
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      ctx.strokeStyle = s.accentHex;

      if (s.visualMode === 'terrain') {
        const rows = 16;
        for (let r = 0; r < rows; r++) {
          ctx.beginPath();
          ctx.globalAlpha = 0.25 + (r / rows) * 0.7;
          ctx.lineWidth = r % 4 === 0 ? 2 : 1.1;
          const baseY = 95 + r * 18;
          for (let x = 36; x <= width - 36; x += 10) {
            const norm = (x - width / 2) / 140;
            const ridge =
              Math.sin(x * 0.018 + phase + r * 0.35) * 18 +
              Math.cos(x * 0.009 - phase * 0.7 + r * 0.2) * 12;
            const envelope = Math.exp(-norm * norm * 0.35);
            const y = baseY - ridge * envelope - Math.sin(r * 0.4 + phase) * 6;
            if (x === 36) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (s.visualMode === 'oscilloscope') {
        for (let layer = 0; layer < 3; layer++) {
          ctx.beginPath();
          ctx.globalAlpha = layer === 0 ? 0.95 : 0.35;
          ctx.lineWidth = layer === 0 ? 2.6 : 1.4;
          for (let x = 24; x <= width - 24; x += 4) {
            const t = x * 0.02 + phase * (1.4 + layer * 0.4);
            const y =
              height / 2 +
              Math.sin(t) * (46 - layer * 10) +
              Math.sin(t * 2.5 + phase) * 18;
            if (x === 24) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (s.visualMode === 'typography') {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#ECE8DF';
        ctx.font = '700 42px "DM Sans", sans-serif';
        const offsetX = Math.sin(phase * 0.8) * 28;
        ctx.fillText('FORM & RHYTHM', 64 + offsetX, height / 2 - 14);
        ctx.fillStyle = s.accentHex;
        ctx.fillRect(64 - offsetX * 0.6, height / 2 + 8, 280, 4);
        ctx.fillStyle = 'rgba(236, 232, 223, 0.55)';
        ctx.font = '500 15px "JetBrains Mono", monospace';
        ctx.fillText(
          `FRAME ${String(Math.floor(phase * 24) % 999).padStart(3, '0')} · SWISS GRID SYNC`,
          64,
          height / 2 + 44
        );
      } else {
        // lattice
        const cx = width / 2;
        const cy = height / 2;
        for (let i = 1; i <= 7; i++) {
          ctx.globalAlpha = 0.2 + i * 0.1;
          ctx.lineWidth = i === 5 ? 2.2 : 1.2;
          const rx = i * 44 + Math.sin(phase + i * 0.5) * 12;
          const ry = i * 24 + Math.cos(phase + i * 0.4) * 8;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, phase * 0.15, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const triggerReaction = (payload: { emoji?: string; stickerUrl?: string }) => {
    const id = `${Date.now()}-${Math.random()}`;
    const leftPct = 15 + Math.floor(Math.random() * 70);
    setFloating((prev) => [...prev.slice(-8), { id, ...payload, leftPct }]);
    window.setTimeout(() => {
      setFloating((prev) => prev.filter((item) => item.id !== id));
    }, 1500);
  };

  const handleSync = () => {
    setIsPlaying(true);
    setSyncNotice('Synced room playback');
    window.setTimeout(() => setSyncNotice(null), 1800);
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed && !chatSticker) return;
    onSendChat(trimmed, chatSticker);
    setChatInput('');
    setChatSticker(undefined);
    setPickerOpen(false);
  };

  const watchers = onlineMakers.filter(
    (m) => m.currentRoom === 'Watch Together' || m.id === currentUserId || m.id === 'm3'
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Watch Together</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--studio-ink-muted)' }}>
            Synced live visual sessions, shader demos, and ambient co-work streams.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono-tabular">
          <Users size={14} />
          <span>{watchers.length} watching together</span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Cinema Stage + Queue */}
        <div className="xl:col-span-8 space-y-4">
          <div
            className="rounded-2xl border overflow-hidden"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            {/* Stage Canvas */}
            <div className="relative aspect-video bg-[#121316] overflow-hidden">
              <canvas
                ref={canvasRef}
                width={800}
                height={450}
                data-testid="watch-together-canvas"
                className="w-full h-full block"
              />

              {/* Top Overlay Info */}
              <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-3 pointer-events-none">
                <div className="px-3 py-1.5 rounded-lg bg-black/65 text-white text-xs font-medium backdrop-blur-xs">
                  {activeSession.title} · @{activeSession.hostHandle}
                </div>
                {syncNotice && (
                  <div className="px-3 py-1.5 rounded-lg bg-emerald-600/90 text-white text-xs font-medium">
                    {syncNotice}
                  </div>
                )}
              </div>

              {/* Floating Reactions */}
              {floating.map((item) => (
                <span
                  key={item.id}
                  className="pointer-events-none absolute bottom-12 text-2xl animate-bounce"
                  style={{ left: `${item.leftPct}%` }}
                  aria-hidden="true"
                >
                  {item.stickerUrl ? (
                    <img
                      src={item.stickerUrl}
                      alt=""
                      className="w-12 h-12 object-contain sticker-outline-safe"
                    />
                  ) : (
                    item.emoji
                  )}
                </span>
              ))}
            </div>

            {/* Playback Controls Bar */}
            <div className="p-4 space-y-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause stream' : 'Play stream'}
                  className="w-9 h-9 rounded-xl flex items-center justify-center studio-smooth cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  {isPlaying ? <Pause size={16} /> : <Play size={16} className="fill-current" />}
                </button>

                <span className="text-xs font-mono-tabular w-11 shrink-0">
                  {formatTimecode(elapsedSec)}
                </span>

                <input
                  type="range"
                  min={0}
                  max={activeSession.durationSec}
                  value={elapsedSec}
                  onChange={(e) => setElapsedSec(Number(e.target.value))}
                  aria-label="Seek stream timeline"
                  className="flex-1 cursor-pointer accent-current"
                  style={{ color: 'var(--studio-accent)' }}
                />

                <span
                  className="text-xs font-mono-tabular w-11 text-right shrink-0"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {formatTimecode(activeSession.durationSec)}
                </span>

                <button
                  type="button"
                  onClick={handleSync}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium studio-smooth cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--studio-border)' }}
                >
                  <RefreshCw size={12} />
                  <span>Sync</span>
                </button>
              </div>

              {/* Quick Reactions & Watchers */}
              <div
                className="pt-3 border-t flex flex-wrap items-center justify-between gap-3"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs mr-1" style={{ color: 'var(--studio-ink-muted)' }}>
                    React:
                  </span>
                  {['🔥', '⚡', '👏', '✨'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => triggerReaction({ emoji })}
                      aria-label={`Send ${emoji} reaction`}
                      className="px-2.5 py-1 rounded-lg border text-sm hover:scale-105 studio-smooth cursor-pointer"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      {emoji}
                    </button>
                  ))}
                  {STAGE_CAT_REACTIONS.map((cat) => (
                    <button
                      key={cat.label}
                      type="button"
                      onClick={() => triggerReaction({ stickerUrl: cat.url })}
                      aria-label={`Send ${cat.label} stage sticker`}
                      title={cat.label}
                      className="p-1 rounded-lg border hover:scale-105 studio-smooth cursor-pointer"
                      style={{
                        borderColor: 'var(--studio-border)',
                        backgroundColor: 'var(--studio-sticker-bg)',
                      }}
                    >
                      <img
                        src={cat.url}
                        alt={cat.label}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 object-contain"
                      />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span style={{ color: 'var(--studio-ink-muted)' }}>In room:</span>
                  <div className="flex -space-x-1.5">
                    {watchers.map((w) => (
                      <span key={w.id} title={`${w.name} (@${w.handle})`}>
                        <MakerAvatar
                          maker={w}
                          size="sm"
                          showListeningRing={false}
                        />
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Up Next Queue */}
          <div className="space-y-2.5">
            <h2 className="font-display text-sm font-semibold">Up Next in Room</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {sessions.map((item) => {
                const selected = item.id === activeSession.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveId(item.id);
                      setElapsedSec(0);
                      setIsPlaying(true);
                    }}
                    className="text-left p-3.5 rounded-xl border studio-smooth cursor-pointer flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--studio-surface)',
                      borderColor: selected ? 'var(--studio-accent)' : 'var(--studio-border)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-display text-sm font-semibold truncate">
                        {item.title}
                      </div>
                      <div
                        className="text-xs font-mono-tabular mt-0.5 truncate"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        @{item.hostHandle} · {item.category} · {formatTimecode(item.durationSec)}
                      </div>
                    </div>
                    <span
                      className="text-xs font-semibold shrink-0"
                      style={{ color: selected ? 'var(--studio-accent)' : 'var(--studio-ink-muted)' }}
                    >
                      {selected ? 'Playing' : 'Play'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Live Room Chat */}
        <div
          className="xl:col-span-4 rounded-2xl border flex flex-col h-[520px] xl:h-auto xl:min-h-[540px]"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div
            className="px-4 py-3 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <h2 className="font-display text-sm font-semibold">Room Chat</h2>
            <span
              className="text-xs font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {messages.length} messages
            </span>
          </div>

          <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-3.5">
            {messages.map((msg) => (
              <div key={msg.id} className="text-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{msg.authorName}</span>
                  <span
                    className="font-mono-tabular"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {msg.createdAt}
                  </span>
                </div>
                {msg.text && (
                  <p
                    className="mt-0.5 text-[13px] leading-relaxed"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {msg.text}
                  </p>
                )}
                {msg.stickerUrl && (
                  <img
                    src={msg.stickerUrl}
                    alt="Room chat cat sticker"
                    referrerPolicy="no-referrer"
                    className="mt-1 w-20 h-20 object-contain sticker-outline-safe block"
                  />
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSend}
            className="relative p-3 border-t space-y-2"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            {pickerOpen && (
              <div className="absolute bottom-full left-2 right-2 mb-2 z-20">
                <StickerPicker
                  compact
                  selectedUrl={chatSticker}
                  onClose={() => setPickerOpen(false)}
                  onSelect={(s) => {
                    setChatSticker(s.url);
                    setPickerOpen(false);
                  }}
                />
              </div>
            )}

            {chatSticker && (
              <div className="flex items-center gap-2">
                <div
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--studio-sticker-bg)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <img
                    src={chatSticker}
                    alt="Selected sticker"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setChatSticker(undefined)}
                    aria-label="Remove room chat sticker"
                    className="p-0.5 text-[#181715]/70 hover:text-[#181715] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                aria-label="Attach cat sticker to room chat"
                className="p-2 rounded-xl border studio-smooth cursor-pointer shrink-0"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: pickerOpen ? 'var(--studio-surface-muted)' : 'transparent',
                }}
              >
                <SmilePlus size={15} />
              </button>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Say something to the room..."
                aria-label="Send Watch Together room chat message"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
              />
              <button
                type="submit"
                disabled={!chatInput.trim() && !chatSticker}
                aria-label="Send message"
                className="p-2.5 rounded-xl studio-smooth cursor-pointer disabled:opacity-40 shrink-0"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
