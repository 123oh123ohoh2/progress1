import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowUpRight, PartyPopper } from 'lucide-react';
import {
  DAILY_PROMPT_MASCOT,
  LOGO_COMPANION_STICKER,
} from '../data/stickers';
import { playListenTogetherSound, playReactionSound } from '../utils/soundEffects';

interface NewYearEventBannerProps {
  onLogNewYearPost: () => void;
}

const CAT_WAVE = '/assets/aistudio/hi_31bfce5e.png';
const CAT_HEART = '/assets/aistudio/mwa_f0166b94.png';
const CAT_KISS = '/assets/aistudio/kiss_123e4285.png';
const CAT_HUG = '/assets/aistudio/squuish_1988bb9a.png';
const CAT_ROSE = '/assets/aistudio/romantic_723683a7.png';

interface CountdownParts {
  targetYear: number;
  isNewYear: boolean;
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
}

function getNewYearCountdown(nowMs: number): CountdownParts {
  const now = new Date(nowMs);
  const currentYear = now.getFullYear();
  const isJanFirst = now.getMonth() === 0 && now.getDate() === 1;
  if (isJanFirst) {
    return {
      targetYear: currentYear,
      isNewYear: true,
      days: '00',
      hours: '00',
      minutes: '00',
      seconds: '00',
    };
  }

  const targetYear = currentYear + 1;
  const target = new Date(targetYear, 0, 1, 0, 0, 0, 0).getTime();
  const diff = Math.max(0, target - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    targetYear,
    isNewYear: diff <= 0,
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

function useNewYearCountdown(): CountdownParts {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return useMemo(() => getNewYearCountdown(nowMs), [nowMs]);
}

const SPARKLES = [
  { top: '14%', left: '8%', size: 12, delay: '0s', color: '#fff8c5' },
  { top: '78%', left: '19%', size: 10, delay: '0.7s', color: '#a5f3fc' },
  { top: '18%', left: '41%', size: 14, delay: '1.3s', color: '#fbcfe8' },
  { top: '80%', left: '53%', size: 11, delay: '0.4s', color: '#ffffff' },
  { top: '16%', left: '69%', size: 13, delay: '1.6s', color: '#fde68a' },
  { top: '74%', left: '88%', size: 12, delay: '0.9s', color: '#a7f3d0' },
];

const FLOATING_PETALS = [
  { left: '9%', delay: '0s', duration: '5.2s', color: '#fde047', shape: 'star' as const },
  { left: '21%', delay: '1.8s', duration: '5.8s', color: '#f9a8d4', shape: 'heart' as const },
  { left: '34%', delay: '0.9s', duration: '4.9s', color: '#67e8f9', shape: 'dot' as const },
  { left: '47%', delay: '2.6s', duration: '5.5s', color: '#c4b5fd', shape: 'star' as const },
  { left: '60%', delay: '0.5s', duration: '5.1s', color: '#86efac', shape: 'dot' as const },
  { left: '72%', delay: '2.1s', duration: '5.7s', color: '#fbcfe8', shape: 'heart' as const },
  { left: '84%', delay: '1.2s', duration: '5.0s', color: '#fef08a', shape: 'star' as const },
  { left: '93%', delay: '2.9s', duration: '5.4s', color: '#a5f3fc', shape: 'dot' as const },
];

const BURST_PARTICLES = [
  { tx: '-110px', ty: '-48px', color: '#fde047', size: 12 },
  { tx: '108px', ty: '-52px', color: '#67e8f9', size: 12 },
  { tx: '-132px', ty: '16px', color: '#ff85d0', size: 10 },
  { tx: '130px', ty: '18px', color: '#86efac', size: 10 },
  { tx: '-48px', ty: '-72px', color: '#ffffff', size: 13 },
  { tx: '52px', ty: '-70px', color: '#fdba74', size: 11 },
  { tx: '-68px', ty: '48px', color: '#e879f9', size: 10 },
  { tx: '72px', ty: '46px', color: '#fef08a', size: 10 },
  { tx: '-156px', ty: '-18px', color: '#7dd3fc', size: 9 },
  { tx: '152px', ty: '-20px', color: '#fbcfe8', size: 9 },
  { tx: '0px', ty: '-78px', color: '#fde047', size: 13 },
  { tx: '6px', ty: '58px', color: '#67e8f9', size: 10 },
];

export function NewYearEventBanner({ onLogNewYearPost }: NewYearEventBannerProps) {
  const countdown = useNewYearCountdown();
  const [celebrateBurst, setCelebrateBurst] = useState(0);

  const triggerCelebration = () => {
    setCelebrateBurst((c) => c + 1);
    playReactionSound();
    window.setTimeout(() => {
      playListenTogetherSound();
    }, 95);
  };

  return (
    <section
      data-testid="new-year-event-banner"
      aria-label={`New Year ${countdown.targetYear} Studio Celebration`}
      className="ny-dopamine-banner relative overflow-hidden rounded-[26px] px-6 py-5 sm:px-8 sm:py-6"
    >
      {/* Layer 1: Smooth Iridescent Aurora Sky & Drifting Liquid Bokeh Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 12% 24%, rgba(255, 240, 130, 0.56), transparent 42%), radial-gradient(circle at 48% 92%, rgba(255, 92, 198, 0.48), transparent 46%), radial-gradient(circle at 86% 18%, rgba(72, 238, 255, 0.54), transparent 44%)',
        }}
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="ny-orb-a absolute -top-10 left-[14%] w-40 h-40 rounded-full blur-3xl"
          style={{ backgroundColor: 'rgba(255, 232, 102, 0.42)' }}
        />
        <div
          className="ny-orb-b absolute -bottom-12 left-[42%] w-44 h-44 rounded-full blur-3xl"
          style={{ backgroundColor: 'rgba(255, 102, 212, 0.42)' }}
        />
        <div
          className="ny-orb-a absolute -top-12 right-[12%] w-40 h-40 rounded-full blur-3xl"
          style={{ backgroundColor: 'rgba(64, 235, 255, 0.44)', animationDelay: '2.5s' }}
        />
      </div>

      {/* Layer 2: Dreamy Background Cat Emoticon Artwork Composition */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${
          celebrateBurst > 0 ? 'ny-bg-cat-pulse' : ''
        }`}
        key={`bg-cats-${celebrateBurst}`}
      >
        <img
          src={LOGO_COMPANION_STICKER}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat absolute -bottom-5 left-[43%] sm:left-[47%] w-36 h-36 sm:w-44 sm:h-44 object-contain opacity-32 sm:opacity-38"
          style={{
            filter: 'drop-shadow(0 0 22px rgba(255, 255, 255, 0.5)) saturate(1.12)',
          }}
        />
        <img
          src={CAT_WAVE}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat-alt absolute -top-3 -left-3 w-24 h-24 sm:w-28 sm:h-28 object-contain opacity-24 sm:opacity-28"
          style={{
            filter: 'drop-shadow(0 0 18px rgba(255, 240, 180, 0.4))',
          }}
        />
        <img
          src={CAT_HEART}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat absolute -bottom-4 left-[22%] w-24 h-24 object-contain opacity-20 hidden md:block"
          style={{
            filter: 'drop-shadow(0 0 16px rgba(255, 180, 235, 0.4))',
          }}
        />
        <img
          src={CAT_KISS}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat-alt absolute -top-4 left-[33%] w-20 h-20 object-contain opacity-20 hidden lg:block"
        />
        <img
          src={CAT_ROSE}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat-alt absolute -bottom-4 right-[14%] w-28 h-28 object-contain opacity-24 hidden sm:block"
          style={{
            filter: 'drop-shadow(0 0 18px rgba(165, 243, 252, 0.4))',
          }}
        />
        <img
          src={DAILY_PROMPT_MASCOT}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat absolute -top-4 -right-3 w-28 h-28 object-contain opacity-24 sm:opacity-28"
          style={{
            filter: 'drop-shadow(0 0 18px rgba(165, 243, 252, 0.45))',
          }}
        />
        <img
          src={CAT_HUG}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat absolute -top-3 right-[27%] w-20 h-20 object-contain opacity-18 hidden xl:block"
        />
      </div>

      {/* Layer 3: Silky Frosted Scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 backdrop-blur-[0.5px]"
        style={{
          background:
            'linear-gradient(108deg, rgba(20, 7, 42, 0.5) 0%, rgba(28, 10, 54, 0.28) 48%, rgba(16, 10, 42, 0.48) 100%)',
        }}
      />

      {/* Layer 4: Dual Silky Liquid-Glass Sheen Sweeps */}
      <div
        aria-hidden="true"
        className="ny-prism-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 bg-gradient-to-r from-transparent via-white/32 to-transparent"
      />
      <div
        aria-hidden="true"
        className="ny-prism-sheen-slow pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-[#fff7b8]/28 to-transparent"
      />

      {/* Layer 5: Gentle Translucent Floating Petals & Twinkling Stars */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {FLOATING_PETALS.map((cf, idx) => {
          if (cf.shape === 'heart') {
            return (
              <svg
                key={idx}
                viewBox="0 0 24 24"
                width="11"
                height="11"
                className="ny-confetti absolute -top-3"
                style={{
                  left: cf.left,
                  color: cf.color,
                  animationDelay: cf.delay,
                  animationDuration: cf.duration,
                  filter: `drop-shadow(0 0 6px ${cf.color})`,
                }}
              >
                <path
                  fill="currentColor"
                  d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                />
              </svg>
            );
          }
          if (cf.shape === 'star') {
            return (
              <svg
                key={idx}
                viewBox="0 0 24 24"
                width="11"
                height="11"
                className="ny-confetti absolute -top-3"
                style={{
                  left: cf.left,
                  color: cf.color,
                  animationDelay: cf.delay,
                  animationDuration: cf.duration,
                  filter: `drop-shadow(0 0 6px ${cf.color})`,
                }}
              >
                <path
                  fill="currentColor"
                  d="M12 1.5l2.5 7.9 7.9 2.6-7.9 2.5L12 22.5l-2.5-8-7.9-2.5 7.9-2.6z"
                />
              </svg>
            );
          }
          return (
            <span
              key={idx}
              className="ny-confetti absolute -top-3 w-1.5 h-1.5 rounded-full"
              style={{
                left: cf.left,
                backgroundColor: cf.color,
                animationDelay: cf.delay,
                animationDuration: cf.duration,
                boxShadow: `0 0 8px ${cf.color}`,
              }}
            />
          );
        })}

        {SPARKLES.map((sp, idx) => (
          <svg
            key={idx}
            viewBox="0 0 24 24"
            width={sp.size}
            height={sp.size}
            className="ny-twinkle absolute"
            style={{
              top: sp.top,
              left: sp.left,
              animationDelay: sp.delay,
              color: sp.color,
              filter: `drop-shadow(0 0 6px ${sp.color})`,
            }}
          >
            <path
              fill="currentColor"
              d="M12 1.5l2.5 7.9 7.9 2.6-7.9 2.5L12 22.5l-2.5-8-7.9-2.5 7.9-2.6z"
            />
          </svg>
        ))}
      </div>

      {/* Layer 6: Click-Triggered Soft Shockwave + Starlight Burst */}
      {celebrateBurst > 0 && (
        <>
          <div
            key={`flash-${celebrateBurst}`}
            aria-hidden="true"
            className="ny-flash-pop pointer-events-none absolute inset-0 bg-white/35 z-10"
          />
          <div
            key={`burst-${celebrateBurst}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
          >
            <div className="ny-shockwave absolute w-36 h-36 rounded-full bg-white/25 blur-md" />
            {BURST_PARTICLES.map((p, idx) => (
              <svg
                key={idx}
                viewBox="0 0 24 24"
                width={p.size}
                height={p.size}
                className="ny-burst-spark absolute"
                style={
                  {
                    color: p.color,
                    filter: `drop-shadow(0 0 8px ${p.color})`,
                    '--tx': p.tx,
                    '--ty': p.ty,
                  } as CSSProperties
                }
              >
                <path
                  fill="currentColor"
                  d="M12 1.5l2.5 7.9 7.9 2.6-7.9 2.5L12 22.5l-2.5-8-7.9-2.5 7.9-2.6z"
                />
              </svg>
            ))}
          </div>
        </>
      )}

      {/* Layer 7: Clean Modern Outline-Free Foreground Content */}
      <div className="relative z-20 flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-6">
        <div className="min-w-0 flex-1 space-y-1.5 text-white">
          <div className="flex items-center gap-2 text-xs font-medium text-white/90">
            <span className="font-semibold text-[#FFF4A3]">
              New Year Event
            </span>
            <span aria-hidden="true" className="text-white/55">
              ·
            </span>
            <span className="font-mono-tabular text-[#BAE6FD]">
              Welcome {countdown.targetYear}
            </span>
          </div>

          <h2
            className="font-display text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-tight leading-none"
            style={{ textWrap: 'balance' }}
          >
            <span className="ny-year-glitter font-logo pr-0.5">
              {countdown.targetYear}
            </span>
          </h2>

          <p className="text-xs sm:text-sm text-white/90 max-w-xl leading-snug">
            happy new years from the progress crew!
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 shrink-0">
          {!countdown.isNewYear && (
            <div
              className="flex items-center gap-1.5 text-white drop-shadow-xs"
              aria-label="Countdown to midnight"
            >
              {[
                { value: countdown.days, label: 'd' },
                { value: countdown.hours, label: 'h' },
                { value: countdown.minutes, label: 'm' },
                { value: countdown.seconds, label: 's' },
              ].map((unit, idx) => (
                <div key={unit.label} className="flex items-baseline gap-0.5">
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className="text-white/60 font-mono-tabular text-xs mx-0.5"
                    >
                      :
                    </span>
                  )}
                  <span className="font-mono-tabular text-sm sm:text-base font-bold leading-none text-[#FFF6A8]">
                    {unit.value}
                  </span>
                  <span className="text-[10px] font-mono-tabular text-white/80">
                    {unit.label}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={triggerCelebration}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none"
            >
              <PartyPopper size={15} />
              <span>
                {celebrateBurst > 0 ? `Celebrate · +${celebrateBurst}` : 'Celebrate'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                playReactionSound();
                onLogNewYearPost();
              }}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-white text-[#20093b] hover:bg-[#fff9db] text-xs font-bold shadow-[0_10px_28px_rgba(255,255,255,0.28)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none"
            >
              <span>Post {countdown.targetYear} Wish</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function NewYearSidebarCard() {
  const targetYear = useMemo(() => {
    const now = new Date();
    return now.getMonth() === 0 && now.getDate() === 1
      ? now.getFullYear()
      : now.getFullYear() + 1;
  }, []);

  return (
    <div
      data-testid="sidebar-new-year-card"
      className="ny-sidebar-muted relative overflow-hidden rounded-2xl p-3.5 text-white select-none"
    >
      {/* Soft pastel ambient scrim for calm, muted contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(145deg, rgba(24, 15, 42, 0.56) 0%, rgba(34, 22, 56, 0.44) 60%, rgba(20, 14, 38, 0.58) 100%)',
        }}
      />

      {/* Dreamy background cat emoticons */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <img
          src={LOGO_COMPANION_STICKER}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat absolute -bottom-3 -right-2 w-20 h-20 object-contain opacity-24"
        />
        <img
          src={CAT_WAVE}
          alt=""
          referrerPolicy="no-referrer"
          className="ny-bg-cat-alt absolute -top-2 right-9 w-12 h-12 object-contain opacity-18"
        />
      </div>

      {/* Gentle glass sweep */}
      <div
        aria-hidden="true"
        className="ny-prism-sheen-slow pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 bg-gradient-to-r from-transparent via-white/16 to-transparent"
      />

      <div className="relative z-10 space-y-1">
        <div className="text-[11px] font-medium text-[#FCE7A2]/90">
          New Year Event
        </div>
        <div className="font-display text-sm font-bold tracking-tight leading-snug text-white">
          Hello{' '}
          <span className="font-logo text-[#FFF5B8]">
            {targetYear}
          </span>
        </div>
        <p className="text-[11px] text-white/80 leading-snug">
          Celebrating a fresh year with the studio crew.
        </p>
      </div>
    </div>
  );
}
