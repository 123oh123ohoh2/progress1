import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { stickerUrlToToken } from '../utils/backendAdapter';

export interface EmoticonHoverBubbleProps {
  src: string;
  token?: string | null;
  alt?: string;
  className?: string;
  wrapperClassName?: string;
}

function normalizeTokenLabel(token?: string | null, src?: string): string | null {
  const raw = (token ?? '').trim();
  if (raw) {
    const clean = raw.replace(/^:+|:+$/g, '');
    if (clean) return `:${clean}:`;
  }
  if (src) {
    return stickerUrlToToken(src);
  }
  return null;
}

interface BubbleCoords {
  anchorX: number;
  left: number;
  top: number;
  placement: 'top' | 'bottom';
  previewSize: number;
  tailOffsetX: number;
}

export function EmoticonHoverBubble({
  src,
  token,
  alt,
  className = '',
  wrapperClassName = 'inline-flex items-center align-text-bottom',
}: EmoticonHoverBubbleProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const [coords, setCoords] = useState<BubbleCoords | null>(null);

  const label = normalizeTokenLabel(token, src);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || !label) return;
    const rect = el.getBoundingClientRect();
    const previewSize = Math.min(128, Math.max(58, Math.round(rect.width * 1.16)));
    const bubbleEstW = Math.max(previewSize + 24, label.length * 7.2 + 22);
    const bubbleEstH = previewSize + 36;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const anchorX = rect.left + rect.width / 2;
    const minLeft = 10 + bubbleEstW / 2;
    const maxLeft = Math.max(minLeft, vw - 10 - bubbleEstW / 2);
    const left = Math.min(maxLeft, Math.max(minLeft, anchorX));
    const tailOffsetX = Math.max(-bubbleEstW / 2 + 14, Math.min(bubbleEstW / 2 - 14, anchorX - left));

    const placeBelow = rect.top < bubbleEstH + 16 && vh - rect.bottom > bubbleEstH + 16;
    const top = placeBelow ? rect.bottom + 9 : rect.top - 9;

    setCoords({
      anchorX,
      left,
      top,
      placement: placeBelow ? 'bottom' : 'top',
      previewSize,
      tailOffsetX,
    });
  }, [label]);

  const handleOpen = () => {
    if (!label) return;
    updatePosition();
  };

  const handleClose = () => {
    setCoords(null);
  };

  useEffect(() => {
    if (!coords) return;
    const dismiss = () => setCoords(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [coords]);

  if (!label) {
    return (
      <img
        src={src}
        alt={alt ?? ''}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={handleOpen}
        onBlur={handleClose}
        aria-label={label}
        data-emoticon-token={label}
        className={`${wrapperClassName} cursor-default focus:outline-none`}
      >
        <img
          src={src}
          alt={alt ?? label}
          referrerPolicy="no-referrer"
          className={className}
        />
      </span>

      {coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            data-testid="emoticon-hover-bubble"
            className="fixed z-[180] pointer-events-none select-none animate-emoticon-bubble"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform:
                coords.placement === 'top'
                  ? 'translate(-50%, -100%)'
                  : 'translate(-50%, 0%)',
            }}
          >
            <div
              className="relative flex flex-col items-center gap-1.5 px-3 pt-2.5 pb-2 rounded-2xl shadow-xl border"
              style={{
                backgroundColor: '#1b1a18',
                borderColor: 'rgba(255, 255, 255, 0.12)',
                color: '#faf9f7',
              }}
            >
              <img
                src={src}
                alt={label}
                referrerPolicy="no-referrer"
                className="object-contain block"
                style={{
                  width: `${coords.previewSize}px`,
                  height: `${coords.previewSize}px`,
                }}
              />
              <span className="text-[11px] font-mono-tabular font-semibold tracking-tight leading-none whitespace-nowrap text-white/95">
                {label}
              </span>
              <span
                aria-hidden="true"
                className="absolute w-2.5 h-2.5 rotate-45"
                style={{
                  backgroundColor: '#1b1a18',
                  left: `calc(50% + ${coords.tailOffsetX}px)`,
                  ...(coords.placement === 'top'
                    ? {
                        bottom: '-5.5px',
                        transform: 'translateX(-50%) rotate(45deg)',
                        borderRight: '1px solid rgba(255, 255, 255, 0.12)',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
                      }
                    : {
                        top: '-5.5px',
                        transform: 'translateX(-50%) rotate(45deg)',
                        borderLeft: '1px solid rgba(255, 255, 255, 0.12)',
                        borderTop: '1px solid rgba(255, 255, 255, 0.12)',
                      }),
                }}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
