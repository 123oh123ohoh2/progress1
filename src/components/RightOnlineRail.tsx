import { MessageSquare, Music, Tv, X } from 'lucide-react';
import type { MakerProfile } from '../types/studio';
import { formatInstagramLastActive } from '../utils/backendAdapter';
import { splitOnlineAndOfflineMakers } from '../utils/studioLogic';
import { MakerAvatar } from './MakerAvatar';
import { SpotifyEqBars, SpotifyGlyph } from './SpotifyNowPlayingCard';
import { DisplayBadgeIcon } from './UserBadges';

function RobloxGlyph({ size = 11, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M5.164 0L0 18.627L18.836 24L24 5.373L5.164 0ZM14.432 14.524L9.476 13.106L10.894 8.15L15.85 9.568L14.432 14.524Z"
        fill="#E2231A"
      />
    </svg>
  );
}

interface RightOnlineRailProps {
  makers: MakerProfile[];
  currentUserId?: string;
  selectedMakerId: string | null;
  mobileOpen: boolean;
  desktopOpen?: boolean;
  onCloseMobile: () => void;
  onCloseDesktop?: () => void;
  onSelectMaker: (makerId: string | null) => void;
  onToggleFollow: (makerId: string) => void;
  onStartDM: (makerId: string) => void;
  onOpenProfile?: (handle: string) => void;
  onJoinWatchParty?: (partyCode: string) => void;
}

export function RightOnlineRail({
  makers,
  currentUserId = 'me',
  selectedMakerId,
  mobileOpen,
  desktopOpen = true,
  onCloseMobile,
  onCloseDesktop,
  onSelectMaker,
  onToggleFollow,
  onStartDM,
  onOpenProfile,
  onJoinWatchParty,
}: RightOnlineRailProps) {
  const { online, offline } = splitOnlineAndOfflineMakers(makers);
  const selectedMaker = makers.find((m) => m.id === selectedMakerId) ?? null;

  const renderRailBody = (onClose?: () => void) => (
    <div className="flex flex-col h-full p-3.5 select-none">
      <div className="flex items-center justify-between px-1 pb-3">
        <span
          className="text-xs font-semibold uppercase tracking-wider"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          Online · <span className="font-mono-tabular">{online.length}</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide online list"
            title="Hide online list"
            className="p-1 rounded-lg opacity-70 hover:opacity-100 studio-smooth cursor-pointer"
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto studio-scrollbar space-y-1">
        {online.map((maker) => {
          const isSelected = selectedMaker?.id === maker.id;
          const statusLower = (maker.statusText ?? '').trim().toLowerCase();
          const isIdle =
            maker.presenceState === 'idle' ||
            statusLower === 'idle' ||
            statusLower === 'away';
          const watch = maker.watchActivity;
          const isWatching = Boolean(watch && watch.partyCode);
          const isListening =
            !isWatching &&
            Boolean(maker.listeningActivity?.isPlaying && maker.listeningActivity.trackName);
          const roblox = maker.robloxActivity;
          const isRobloxActive =
            !isWatching &&
            !isListening &&
            Boolean(roblox && (roblox.state === 'in_game' || roblox.state === 'in_studio'));
          const robloxLabel = roblox?.gameName
            ? roblox.gameName
            : roblox?.state === 'in_studio'
            ? 'Roblox Studio'
            : 'Playing Roblox';
          const fallbackStatus = isIdle
            ? 'idle'
            : !maker.statusText || statusLower === 'offline'
            ? 'active now'
            : maker.statusText;

          const hasMood = Boolean(
            maker.online &&
              maker.customMood &&
              (maker.customMood.text || maker.customMood.stickerUrl)
          );
          const moodLabel = maker.customMood?.text || 'Mood';

          const activityInfo =
            isWatching && watch
              ? {
                  kind: 'watch' as const,
                  label: watch.partyTitle,
                  tooltip: watch.mediaTitle
                    ? `Watching "${watch.mediaTitle}" in ${watch.partyTitle}`
                    : `In Watch Party: ${watch.partyTitle}`,
                }
              : isListening && maker.listeningActivity
              ? {
                  kind: 'spotify' as const,
                  label: maker.listeningActivity.trackName,
                  tooltip: `Listening to ${maker.listeningActivity.trackName}${
                    maker.listeningActivity.artistNames
                      ? ` by ${maker.listeningActivity.artistNames}`
                      : ''
                  } on Spotify`,
                }
              : isRobloxActive
              ? {
                  kind: 'roblox' as const,
                  label: robloxLabel,
                  tooltip: roblox?.inlineLabel || robloxLabel,
                }
              : null;

          const renderActivityIcon = (kind: 'watch' | 'spotify' | 'roblox') => {
            if (kind === 'watch') {
              return (
                <Tv
                  size={11}
                  className="shrink-0"
                  style={{ color: 'var(--studio-accent)' }}
                />
              );
            }
            if (kind === 'spotify') {
              return <SpotifyGlyph size={11} className="text-[#1DB954] shrink-0" />;
            }
            return <RobloxGlyph size={11} className="shrink-0" />;
          };

          return (
            <button
              key={maker.id}
              type="button"
              onClick={() => onSelectMaker(isSelected ? null : maker.id)}
              className="w-full px-2 py-1.5 rounded-xl flex items-center gap-2.5 text-left studio-smooth cursor-pointer"
              style={{
                backgroundColor: isSelected
                  ? 'var(--studio-surface-muted)'
                  : 'transparent',
              }}
            >
              <MakerAvatar
                maker={maker}
                size="sm"
                showOnlineDot
                showListeningRing={false}
                simpleStatusDot
                dotBorderColor={
                  isSelected ? 'var(--studio-surface-muted)' : 'var(--studio-surface)'
                }
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate flex items-center gap-1.5">
                  <span className="truncate">{maker.name}</span>
                  {hasMood && isWatching && watch && (
                    <span
                      title={
                        watch.mediaTitle
                          ? `Watching "${watch.mediaTitle}" in ${watch.partyTitle}`
                          : `In Watch Party: ${watch.partyTitle}`
                      }
                      className="inline-flex shrink-0"
                    >
                      <Tv size={11} style={{ color: 'var(--studio-accent)' }} />
                    </span>
                  )}
                </div>
                {hasMood && maker.customMood ? (
                  <div
                    className="text-[11px] flex items-center gap-1 min-w-0"
                    style={{ color: 'var(--studio-ink)' }}
                    title={
                      activityInfo
                        ? `${moodLabel} · ${activityInfo.tooltip}`
                        : moodLabel
                    }
                  >
                    {maker.customMood.stickerUrl && (
                      <img
                        src={maker.customMood.stickerUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-3.5 h-3.5 object-contain shrink-0"
                      />
                    )}
                    <span className="truncate font-medium">{moodLabel}</span>
                  </div>
                ) : activityInfo ? (
                  <div
                    className="text-[11px] truncate flex items-center gap-1.5"
                    style={{ color: 'var(--studio-ink-muted)' }}
                    title={activityInfo.tooltip}
                  >
                    {renderActivityIcon(activityInfo.kind)}
                    <span className="truncate">{activityInfo.label}</span>
                  </div>
                ) : (
                  <div
                    className="text-[11px] truncate"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {fallbackStatus}
                  </div>
                )}
              </div>
            </button>
          );
        })}

        {/* Quiet Offline Section */}
        <div
          className="pt-3 mt-3 border-t px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider"
          style={{
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink-muted)',
          }}
        >
          Offline · <span className="font-mono-tabular">{offline.length}</span>
        </div>
        {offline.map((maker) => {
          const offlineLabel = formatInstagramLastActive(maker).toLowerCase();
          return (
            <button
              key={maker.id}
              type="button"
              onClick={() => onSelectMaker(maker.id)}
              className="w-full px-2 py-1.5 rounded-xl flex items-center gap-2.5 text-left opacity-60 hover:opacity-90 studio-smooth cursor-pointer"
            >
              <MakerAvatar maker={maker} size="sm" showListeningRing={false} />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">{maker.name}</div>
                <div
                  className="text-[11px] truncate"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {offlineLabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Maker Quick Card */}
      {selectedMaker && (
        <div
          className="mt-3 p-3 rounded-xl border space-y-2.5 animate-modal-enter"
          style={{
            backgroundColor: 'var(--studio-surface-muted)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MakerAvatar
                maker={selectedMaker}
                size="md"
                showOnlineDot
                dotBorderColor="var(--studio-surface-muted)"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate flex items-center gap-0.5">
                  <span className="truncate">{selectedMaker.name}</span>
                  <DisplayBadgeIcon badgeId={selectedMaker.displayBadge} size={13} />
                </div>
                <div
                  className="text-[11px] font-mono-tabular truncate"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  @{selectedMaker.handle} · {selectedMaker.streakDays}d ·{' '}
                  {selectedMaker.followersCount ?? selectedMaker.followers?.length ?? 0} followers
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectMaker(null)}
              aria-label="Close maker card"
              className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          {selectedMaker.online &&
            selectedMaker.customMood &&
            (selectedMaker.customMood.text || selectedMaker.customMood.stickerUrl) && (
              <div
                className="flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-lg border"
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-ink)',
                }}
              >
                {selectedMaker.customMood.stickerUrl && (
                  <img
                    src={selectedMaker.customMood.stickerUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 object-contain shrink-0"
                  />
                )}
                <span className="truncate font-medium">
                  {selectedMaker.customMood.text || 'Mood'}
                </span>
              </div>
            )}
          <p
            className="text-[11px] leading-relaxed line-clamp-3"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            {selectedMaker.bio}
          </p>
          {selectedMaker.watchActivity && (
            <div
              className="rounded-lg px-2.5 py-2 space-y-2 border"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {selectedMaker.watchActivity.thumbnailUrl &&
                selectedMaker.watchActivity.sourceType === 'youtube' ? (
                  <img
                    src={selectedMaker.watchActivity.thumbnailUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-9 h-7 rounded-md object-cover shrink-0"
                  />
                ) : (
                  <div
                    className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      color: 'var(--studio-accent)',
                    }}
                  >
                    <Tv size={13} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className="text-[9px] font-mono-tabular uppercase tracking-wider font-semibold truncate"
                    style={{ color: 'var(--studio-accent)' }}
                  >
                    Watching · {selectedMaker.watchActivity.partyTitle}
                  </div>
                  <div className="text-[11px] font-semibold truncate">
                    {selectedMaker.watchActivity.mediaTitle ||
                      selectedMaker.watchActivity.partyTitle}
                  </div>
                </div>
              </div>
              {onJoinWatchParty && (
                <button
                  type="button"
                  onClick={() => onJoinWatchParty(selectedMaker.watchActivity!.partyCode)}
                  className="w-full py-1 px-2 rounded-md text-[11px] font-semibold studio-smooth cursor-pointer text-center"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  Join Party
                </button>
              )}
            </div>
          )}
          {selectedMaker.listeningActivity?.isPlaying && (
            <div
              className="rounded-lg px-2.5 py-2 flex items-center gap-2 border"
              style={{
                background:
                  'linear-gradient(120deg, rgba(11, 51, 32, 0.92) 0%, rgba(20, 92, 54, 0.92) 58%, rgba(29, 185, 84, 0.92) 100%)',
                borderColor: 'rgba(29, 185, 84, 0.35)',
              }}
            >
              {selectedMaker.listeningActivity.albumArt ? (
                <img
                  src={selectedMaker.listeningActivity.albumArt}
                  alt={selectedMaker.listeningActivity.trackName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-md object-cover shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-md bg-white/15 text-white flex items-center justify-center shrink-0">
                  <Music size={12} />
                </div>
              )}
              <div className="min-w-0 flex-1 text-white">
                <div className="flex items-center justify-between gap-1 text-[9px] font-mono-tabular uppercase tracking-wider text-white/80 font-semibold">
                  <span className="truncate">Spotify · Listening</span>
                  <SpotifyEqBars color="#8df5b1" playing className="h-2.5" />
                </div>
                <div className="text-[11px] font-semibold truncate">
                  {selectedMaker.listeningActivity.trackName}
                </div>
              </div>
            </div>
          )}
          <div className="space-y-1.5 pt-0.5">
            {selectedMaker.id !== currentUserId && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onStartDM(selectedMaker.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold studio-smooth cursor-pointer"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  <MessageSquare size={11} />
                  <span>Message</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFollow(selectedMaker.id)}
                  className="py-1.5 px-2.5 rounded-lg border text-[11px] font-medium studio-smooth cursor-pointer"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: 'var(--studio-surface)',
                  }}
                >
                  {selectedMaker.following ? 'Following' : 'Follow'}
                </button>
              </div>
            )}
            {onOpenProfile && (
              <button
                type="button"
                onClick={() => onOpenProfile(selectedMaker.handle)}
                className="w-full py-1.5 px-2 rounded-lg border text-[11px] font-semibold studio-smooth cursor-pointer text-center"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface)',
                }}
              >
                View Public Profile
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Compact Desktop Right Rail (216px, hideable even in full screen) */}
      {desktopOpen && (
        <aside
          className="hidden xl:block w-[216px] shrink-0 border-l sticky top-0 h-screen"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          aria-label="Currently online members"
        >
          {renderRailBody(onCloseDesktop)}
        </aside>
      )}

      {/* Slide-over Right Rail on smaller viewports */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 xl:hidden flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={onCloseMobile}
        >
          <aside
            className="w-[248px] h-full border-l shadow-xl"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {renderRailBody(onCloseMobile)}
          </aside>
        </div>
      )}
    </>
  );
}
