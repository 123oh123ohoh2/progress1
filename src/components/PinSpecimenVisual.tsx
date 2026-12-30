import { useEffect, useState } from 'react';
import type { ProgressPin } from '../types/studio';

interface PinSpecimenVisualProps {
  pin: ProgressPin;
  className?: string;
}

export function PinSpecimenVisual({ pin, className = '' }: PinSpecimenVisualProps) {
  const [imgError, setImgError] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setImgError(false);
    setImgLoaded(false);
  }, [pin.imageUrl]);

  if (pin.visualType === 'image' && pin.imageUrl && !imgError) {
    return (
      <div
        className="relative w-full h-full overflow-hidden"
        style={{ backgroundColor: 'var(--studio-surface-muted)' }}
      >
        {!imgLoaded && (
          <div
            className="absolute inset-0 animate-pulse"
            style={{ backgroundColor: 'var(--studio-surface-muted)' }}
            aria-hidden="true"
          />
        )}
        <img
          src={pin.imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          decoding="async"
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover block transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          } ${className}`}
        />
      </div>
    );
  }

  if (imgError && pin.imageUrl) {
    return (
      <div
        className={`w-full h-full flex flex-col justify-between p-5 select-none ${className}`}
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          color: 'var(--studio-ink)',
        }}
      >
        <div
          className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          <span>@{pin.authorId}</span>
          <span className="capitalize">{pin.category}</span>
        </div>
        <div className="my-2 min-h-0 flex-1 flex flex-col justify-center">
          <p className="font-display text-base font-semibold leading-snug tracking-tight line-clamp-2">
            {pin.title}
          </p>
          <p
            className="mt-2 text-xs leading-relaxed line-clamp-3"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            {pin.note}
          </p>
        </div>
        <div
          className="flex items-center justify-between text-xs pt-3 border-t"
          style={{ borderColor: 'var(--studio-border)', color: 'var(--studio-ink-muted)' }}
        >
          <span>Journal archive</span>
          <span className="font-mono-tabular">{pin.createdAt}</span>
        </div>
      </div>
    );
  }

  if (pin.visualType === 'sticker' && pin.stickerUrl && !imgError) {
    return (
      <div
        className={`w-full h-full relative flex items-center justify-center p-6 select-none ${className}`}
        style={{
          backgroundColor: 'var(--studio-sticker-bg)',
          backgroundImage:
            'radial-gradient(rgba(24, 23, 21, 0.09) 1px, transparent 1px)',
          backgroundSize: '14px 14px',
        }}
      >
        <img
          src={pin.stickerUrl}
          alt={pin.title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full max-w-[82%] max-h-[82%] object-contain drop-shadow-sm"
          loading="lazy"
        />
      </div>
    );
  }

  const variant = pin.isLivePost ? 'type-note' : (pin.specimenVariant ?? 'grid-study');
  const meta = pin.specimenMeta;

  if (variant === 'palette' && meta?.swatches) {
    return (
      <div
        className={`w-full h-full flex flex-col justify-between p-4 select-none ${className}`}
        style={{ backgroundColor: 'var(--studio-surface-muted)' }}
      >
        <div className="flex items-center justify-between text-xs font-mono-tabular opacity-75">
          <span>{meta.primaryLabel}</span>
          <span>{meta.secondaryLabel}</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 my-3 flex-1 min-h-[110px]">
          {meta.swatches.map((hex) => (
            <div
              key={hex}
              className="rounded-lg flex flex-col justify-end p-1.5 border border-black/10"
              style={{ backgroundColor: hex }}
            >
              <span
                className="text-[10px] font-mono-tabular font-medium leading-none px-1 py-0.5 rounded bg-black/55 text-white w-fit"
              >
                {hex}
              </span>
            </div>
          ))}
        </div>
        <div className="text-xs opacity-70 truncate">60% Canvas · 30% Surface · 10% Accent</div>
      </div>
    );
  }

  if (variant === 'waveform') {
    return (
      <div
        className={`w-full h-full flex flex-col justify-between p-3.5 select-none ${className}`}
        style={{ backgroundColor: '#191A1C', color: '#ECE8DF' }}
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#989389]">
          <span className="truncate">{meta?.primaryLabel ?? 'Motion Curve'}</span>
          <span className="shrink-0">160ms</span>
        </div>
        <svg viewBox="0 0 280 120" className="w-full flex-1 min-h-0 my-1" aria-hidden="true">
          <line x1="16" y1="100" x2="264" y2="100" stroke="#31343A" strokeWidth="1" />
          <line x1="16" y1="20" x2="16" y2="100" stroke="#31343A" strokeWidth="1" />
          <line x1="16" y1="100" x2="264" y2="20" stroke="#31343A" strokeDasharray="4 4" strokeWidth="1" />
          <path
            d="M 16 100 C 56 24, 96 20, 264 20"
            fill="none"
            stroke="var(--studio-accent)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="56" cy="24" r="4" fill="#ECE8DF" />
          <circle cx="96" cy="20" r="4" fill="var(--studio-accent)" />
        </svg>
        {meta?.codeLine && (
          <code className="text-[10px] font-mono-tabular text-[#E2B714] truncate">
            {meta.codeLine}
          </code>
        )}
      </div>
    );
  }

  if (variant === 'pcb-trace') {
    return (
      <div
        className={`w-full h-full flex flex-col justify-between p-4 select-none ${className}`}
        style={{ backgroundColor: '#122019', color: '#D9EFE2' }}
      >
        <div className="flex items-center justify-between text-[11px] font-mono-tabular opacity-75">
          <span>{meta?.primaryLabel ?? 'PCB Matrix'}</span>
          <span>{meta?.secondaryLabel ?? '4-Layer'}</span>
        </div>
        <svg viewBox="0 0 260 120" className="w-full h-28 my-2" aria-hidden="true">
          <g stroke="#34D399" strokeWidth="1.5" fill="none" opacity="0.85">
            <path d="M 20 25 H 80 L 98 43 H 180 L 198 25 H 240" />
            <path d="M 20 50 H 70 L 92 72 H 170 L 192 50 H 240" />
            <path d="M 20 85 H 110 L 128 103 H 240" />
            <path d="M 55 15 V 105" strokeDasharray="3 3" opacity="0.45" />
            <path d="M 140 15 V 105" strokeDasharray="3 3" opacity="0.45" />
          </g>
          {[
            [20, 25],
            [240, 25],
            [20, 50],
            [240, 50],
            [20, 85],
            [240, 103],
            [98, 43],
            [170, 72],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="3.5" fill="#FBBF24" />
          ))}
        </svg>
        <div className="text-[11px] font-mono-tabular opacity-75">RP2040 · Differential Pair</div>
      </div>
    );
  }

  if (variant === 'type-note') {
    const isLive = Boolean(pin.isLivePost);
    const liveSnippet = pin.note && pin.note !== pin.title
      ? pin.note
      : pin.title;
    return (
      <div
        className={`w-full h-full flex flex-col justify-between p-5 select-none ${className}`}
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          color: 'var(--studio-ink)',
        }}
      >
        <div
          className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          <span className="truncate">{isLive ? `@${pin.authorId}` : (meta?.primaryLabel ?? 'Field Note')}</span>
          {isLive && <span className="shrink-0 capitalize">{pin.category}</span>}
        </div>
        {isLive ? (
          <div className="my-2 min-h-0 flex-1 flex flex-col justify-center overflow-hidden">
            <p className="font-display text-base font-semibold leading-snug tracking-tight line-clamp-2">
              {pin.title}
            </p>
            {pin.note && pin.note !== pin.title && (
              <p
                className="mt-2 text-xs leading-relaxed line-clamp-4"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {liveSnippet}
              </p>
            )}
          </div>
        ) : (
          <blockquote className="font-display text-lg font-semibold leading-snug tracking-tight my-3">
            “Small daily artifacts compound faster than grand weekend rewrites.”
          </blockquote>
        )}
        <div
          className="flex items-center justify-between text-xs pt-3 border-t"
          style={{ borderColor: 'var(--studio-border)', color: 'var(--studio-ink-muted)' }}
        >
          <span>{isLive ? 'Journal entry' : (meta?.secondaryLabel ?? 'Field Note')}</span>
          <span className="font-mono-tabular">{isLive ? pin.createdAt : '33d'}</span>
        </div>
      </div>
    );
  }

  if (variant === 'shader-field') {
    return (
      <div
        className={`w-full h-full flex flex-col justify-between p-4 select-none ${className}`}
        style={{ backgroundColor: '#16181D', color: '#E6EAF2' }}
      >
        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#8E96A8]">
          <span>{meta?.primaryLabel ?? 'SDF Field'}</span>
          <span>60fps</span>
        </div>
        <svg viewBox="0 0 260 120" className="w-full h-28 my-2" aria-hidden="true">
          {[14, 24, 34, 44, 54].map((r, i) => (
            <ellipse
              key={r}
              cx="130"
              cy="62"
              rx={r * 2.1}
              ry={r}
              fill="none"
              stroke={i === 2 ? 'var(--studio-accent)' : '#3A4152'}
              strokeWidth={i === 2 ? '2' : '1.2'}
            />
          ))}
        </svg>
        {meta?.codeLine && (
          <code className="text-[11px] font-mono-tabular text-[#88C0D0] truncate">
            {meta.codeLine}
          </code>
        )}
      </div>
    );
  }

  // grid-study & image fallback
  return (
    <div
      className={`w-full h-full flex flex-col justify-between p-4 select-none ${className}`}
      style={{
        backgroundColor: 'var(--studio-surface-muted)',
        color: 'var(--studio-ink)',
      }}
    >
      <div className="flex items-center justify-between text-[11px] font-mono-tabular" style={{ color: 'var(--studio-ink-muted)' }}>
        <span>{meta?.primaryLabel ?? pin.title}</span>
        <span>{meta?.secondaryLabel ?? pin.category}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 my-3 flex-1 min-h-[100px]">
        <div className="rounded-md border p-2 flex items-end text-[10px] font-mono-tabular" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-surface)' }}>
          col 01
        </div>
        <div className="rounded-md border p-2 flex items-end text-[10px] font-mono-tabular row-span-2" style={{ borderColor: 'var(--studio-accent)', backgroundColor: 'var(--studio-surface)' }}>
          balanced
        </div>
        <div className="rounded-md border p-2 flex items-end text-[10px] font-mono-tabular" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-surface)' }}>
          col 03
        </div>
        <div className="rounded-md border p-2 flex items-end text-[10px] font-mono-tabular" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-surface)' }}>
          O(n·k)
        </div>
        <div className="rounded-md border p-2 flex items-end text-[10px] font-mono-tabular" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-surface)' }}>
          0px shift
        </div>
      </div>
      {meta?.codeLine && (
        <code className="text-[11px] font-mono-tabular truncate" style={{ color: 'var(--studio-ink-muted)' }}>
          {meta.codeLine}
        </code>
      )}
    </div>
  );
}
