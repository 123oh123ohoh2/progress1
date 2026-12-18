import { useState } from 'react';
import { LOGO_COMPANION_STICKER } from '../data/stickers';

interface ProgressLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ProgressLogo({ size = 'md', className = '' }: ProgressLogoProps) {
  const [imgError, setImgError] = useState(false);

  const textSize =
    size === 'lg'
      ? 'text-[38px]'
      : size === 'sm'
      ? 'text-[22px]'
      : 'text-[30px]';

  const imgSize =
    size === 'lg'
      ? 'w-14 h-12'
      : size === 'sm'
      ? 'w-8 h-7'
      : 'w-11 h-10';

  const dotSize =
    size === 'lg'
      ? 'w-2 h-2 translate-y-[6px]'
      : size === 'sm'
      ? 'w-1.5 h-1.5 translate-y-[3px]'
      : 'w-[7px] h-[7px] translate-y-[5px]';

  return (
    <span className={`inline-flex items-center gap-1.5 select-none ${className}`}>
      <span
        className={`font-logo ${textSize} leading-none tracking-[-0.02em]`}
        style={{ color: 'var(--studio-ink)' }}
      >
        progress
      </span>
      <span
        aria-hidden="true"
        className={`inline-block ${dotSize} rounded-full mx-0.5 shrink-0`}
        style={{ backgroundColor: 'var(--studio-accent)' }}
      />
      {!imgError && (
        <img
          src={LOGO_COMPANION_STICKER}
          alt="Progress companion kittens"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${imgSize} object-contain shrink-0 sticker-outline-safe`}
        />
      )}
    </span>
  );
}
