import { Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Video, VideoOff } from 'lucide-react';
import type { CallLogData, MakerProfile } from '../types/studio';
import { getCallLogCopy, normalizeCallHandle } from '../utils/callProtocol';

interface DmCallLogCardProps {
  log: CallLogData;
  currentUserHandle: string;
  partner: MakerProfile;
  timestamp: string;
  onCallBack?: (video: boolean) => void;
  onOpenMaker?: (handle: string) => void;
}

export function DmCallLogCard({
  log,
  currentUserHandle,
  partner,
  timestamp,
  onCallBack,
  onOpenMaker,
}: DmCallLogCardProps) {
  const copy = getCallLogCopy(log, currentUserHandle);
  const viewerKey = normalizeCallHandle(currentUserHandle);
  const otherHandle =
    viewerKey && normalizeCallHandle(log.callerHandle) === viewerKey
      ? log.calleeHandle
      : log.callerHandle;

  const isAlert = copy.tone === 'alert';
  const isPositive = copy.tone === 'positive';

  const accentColor = isAlert
    ? '#cf3a3e'
    : isPositive
    ? 'var(--studio-online)'
    : 'var(--studio-ink-muted)';

  const iconBg = isAlert
    ? 'color-mix(in srgb, #cf3a3e 12%, transparent)'
    : isPositive
    ? 'color-mix(in srgb, var(--studio-online) 13%, transparent)'
    : 'var(--studio-surface-muted)';

  const iconBorder = isAlert
    ? 'color-mix(in srgb, #cf3a3e 28%, transparent)'
    : isPositive
    ? 'color-mix(in srgb, var(--studio-online) 28%, transparent)'
    : 'var(--studio-border)';

  const Icon = log.video
    ? log.outcome === 'ended'
      ? Video
      : VideoOff
    : log.outcome === 'missed'
    ? PhoneMissed
    : log.outcome === 'declined' || log.outcome === 'busy'
    ? PhoneOff
    : log.outcome === 'cancelled'
    ? copy.direction === 'incoming'
      ? PhoneMissed
      : PhoneOutgoing
    : copy.direction === 'incoming'
    ? PhoneIncoming
    : PhoneOutgoing;

  // Render clickable @handle inside headline cleanly without HTML injection
  const handleToken = `@${otherHandle}`;
  const tokenIdx = copy.headline.indexOf(handleToken);
  const headlineBefore = tokenIdx >= 0 ? copy.headline.slice(0, tokenIdx) : copy.headline;
  const headlineAfter = tokenIdx >= 0 ? copy.headline.slice(tokenIdx + handleToken.length) : '';

  return (
    <div
      data-testid="dm-call-log-card"
      data-outcome={log.outcome}
      className="w-full flex justify-center my-2 px-1"
    >
      <div
        className="w-full max-w-[420px] rounded-2xl border border-b-[3px] px-3.5 py-3 flex items-center gap-3 transition-[transform,border-color,background-color] duration-150 animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: isAlert
            ? 'color-mix(in srgb, #cf3a3e 26%, var(--studio-border))'
            : isPositive
            ? 'color-mix(in srgb, var(--studio-online) 26%, var(--studio-border))'
            : 'var(--studio-border)',
          borderBottomColor: isAlert
            ? 'color-mix(in srgb, #cf3a3e 42%, var(--studio-border))'
            : isPositive
            ? 'color-mix(in srgb, var(--studio-online) 42%, var(--studio-border))'
            : 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
        }}
      >
        {/* Tactile status icon square */}
        <div
          className="w-10 h-10 rounded-xl border border-b-[2px] flex items-center justify-center shrink-0"
          style={{
            backgroundColor: iconBg,
            borderColor: iconBorder,
            color: accentColor,
          }}
          aria-hidden="true"
        >
          <Icon size={17} strokeWidth={2.2} />
        </div>

        {/* Crisp Monkeytype-style hierarchy & unboxed mono metadata */}
        <div className="min-w-0 flex-1">
          <div
            className="text-[13px] font-semibold leading-snug tracking-tight"
            style={{ color: 'var(--studio-ink)' }}
          >
            {headlineBefore}
            {tokenIdx >= 0 &&
              (onOpenMaker ? (
                <button
                  type="button"
                  onClick={() => onOpenMaker(partner.id)}
                  className="font-semibold hover:underline underline-offset-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 rounded-sm"
                  style={{ color: accentColor, outlineColor: 'var(--studio-accent)' }}
                >
                  {handleToken}
                </button>
              ) : (
                <span style={{ color: accentColor }}>{handleToken}</span>
              ))}
            {headlineAfter}
          </div>

          <div
            className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono-tabular"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            <span
              className="font-medium"
              style={{ color: isAlert || isPositive ? accentColor : 'var(--studio-ink-muted)' }}
            >
              {copy.detail}
            </span>
            <span aria-hidden="true">·</span>
            <span>{log.video ? 'Video' : 'Voice'}</span>
            {timestamp && (
              <>
                <span aria-hidden="true">·</span>
                <span>{timestamp}</span>
              </>
            )}
          </div>
        </div>

        {/* Springy Duolingo-style action button */}
        {onCallBack && (
          <button
            type="button"
            onClick={() => onCallBack(log.video)}
            aria-label={`${copy.ctaLabel} (${log.video ? 'video' : 'voice'})`}
            className="shrink-0 h-8 px-3 rounded-xl border border-b-[2px] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-[transform,opacity,background-color] duration-100 hover:opacity-90 active:translate-y-[1px] active:border-b focus-visible:outline-2 focus-visible:outline-offset-2 whitespace-nowrap"
            style={{
              backgroundColor: isAlert
                ? '#cf3a3e'
                : isPositive
                ? 'var(--studio-online)'
                : 'var(--studio-surface-muted)',
              borderColor: isAlert
                ? '#a82c30'
                : isPositive
                ? 'color-mix(in srgb, var(--studio-online) 78%, black)'
                : 'var(--studio-border)',
              color: isAlert || isPositive ? '#ffffff' : 'var(--studio-ink)',
              outlineColor: 'var(--studio-accent)',
            }}
          >
            {log.video ? <Video size={12} strokeWidth={2.2} /> : <Phone size={12} strokeWidth={2.2} />}
            <span>{copy.ctaLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
