import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Flag,
  Flame,
  Gamepad2,
  MessageSquare,
  Music,
  Pencil,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { MakerProfile, ProgressPin } from '../types/studio';
import {
  fetchRobloxPresence,
  fetchSpotifyNowPlaying,
  fetchSteamNowPlaying,
  fetchUserByIdOrUsername,
  fetchUserPosts,
  type RobloxPresenceResponse,
  type SpotifyNowPlayingResponse,
  type SteamNowPlayingResponse,
} from '../services/progressApi';
import {
  mapBackendPostToPin,
  mapBackendUserToMaker,
  normalizeRobloxPresence,
} from '../utils/backendAdapter';
import { getMutualFriendsHandles, getRelationshipStatus } from '../utils/studioLogic';
import { MakerAvatar } from './MakerAvatar';
import { PinSpecimenVisual } from './PinSpecimenVisual';
import { SpotifyNowPlayingCard } from './SpotifyNowPlayingCard';
import {
  BadgeInventory,
  DisplayBadgeIcon,
  RichBioText,
  SpotifyEmbedCard,
  resolveUserBadges,
} from './UserBadges';

interface PublicProfileViewProps {
  targetHandle: string;
  makersById: Record<string, MakerProfile>;
  allPins: ProgressPin[];
  currentUser: MakerProfile;
  isLiveSession: boolean;
  onBack: () => void;
  onEditOwnProfile: () => void;
  onOpenPin: (pinId: string) => void;
  onToggleFollow: (makerId: string) => void;
  onStartDM: (makerId: string) => void;
  onOpenPublicProfile: (handle: string) => void;
  onReportUser?: (maker: MakerProfile) => void;
}

function formatLastActive(ts?: string): string | null {
  if (!ts) return null;
  const ms = new Date(ts).getTime();
  if (Number.isNaN(ms)) return null;
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(diff / 86_400_000);
  if (mins < 2) return 'active just now';
  if (mins < 60) return `active ${mins}m ago`;
  if (hours < 24) return `active ${hours}h ago`;
  if (days === 1) return 'active yesterday';
  return `active ${days}d ago`;
}

export function PublicProfileView({
  targetHandle,
  makersById,
  allPins,
  currentUser,
  isLiveSession,
  onBack,
  onEditOwnProfile,
  onOpenPin,
  onToggleFollow,
  onStartDM,
  onOpenPublicProfile,
  onReportUser,
}: PublicProfileViewProps) {
  const knownMaker =
    makersById[targetHandle] ||
    Object.values(makersById).find(
      (m) => m.handle.toLowerCase() === targetHandle.toLowerCase()
    ) ||
    null;

  const [fetchedMaker, setFetchedMaker] = useState<MakerProfile | null>(null);
  const [livePosts, setLivePosts] = useState<ProgressPin[] | null>(null);
  const [loading, setLoading] = useState(!knownMaker);
  const [spotifyNP, setSpotifyNP] = useState<SpotifyNowPlayingResponse | null>(null);
  const [robloxPresence, setRobloxPresence] = useState<RobloxPresenceResponse | null>(null);
  const [steamNP, setSteamNP] = useState<SteamNowPlayingResponse | null>(null);
  const [bannerError, setBannerError] = useState(false);
  const [followListMode, setFollowListMode] = useState<
    'friends' | 'followers' | 'following' | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    setBannerError(false);
    setFollowListMode(null);
    setSpotifyNP(null);
    setRobloxPresence(null);
    setSteamNP(null);
    setFetchedMaker(null);
    setLivePosts(null);

    if (!isLiveSession && !knownMaker?.backendId) {
      setLoading(false);
      return;
    }

    let intervalId: number | undefined;

    async function loadPublicData() {
      if (!knownMaker) setLoading(true);
      const rawUser = await fetchUserByIdOrUsername(targetHandle, knownMaker?.backendId);
      if (cancelled) return;

      if (rawUser) {
        const mapped = mapBackendUserToMaker(
          rawUser,
          null,
          knownMaker?.online ? { [rawUser.username]: 'online' } : {}
        );
        setFetchedMaker({
          ...knownMaker,
          ...mapped,
          lastActive: mapped.lastActive ?? knownMaker?.lastActive,
          statusText: mapped.lastActive ? mapped.statusText : (knownMaker?.statusText ?? mapped.statusText),
          following: knownMaker?.following ?? mapped.following,
        });

        const refreshPresence = async () => {
          const [sp, rb, st] = await Promise.all([
            fetchSpotifyNowPlaying(rawUser.id).catch(() => null),
            fetchRobloxPresence(rawUser.id).catch(() => null),
            fetchSteamNowPlaying(rawUser.id).catch(() => null),
          ]);
          if (cancelled) return;
          setSpotifyNP(sp);
          setRobloxPresence(rb);
          setSteamNP(st);
        };

        const [posts] = await Promise.all([
          fetchUserPosts(rawUser.username).catch(() => []),
          refreshPresence(),
        ]);
        if (cancelled) return;

        if (posts.length > 0) {
          setLivePosts(posts.map((p) => mapBackendPostToPin(p, currentUser.handle)));
        }

        intervalId = window.setInterval(refreshPresence, 20_000);
      }
      setLoading(false);
    }

    loadPublicData();
    return () => {
      cancelled = true;
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [targetHandle, knownMaker?.backendId, isLiveSession, currentUser.handle]);

  const maker: MakerProfile | null = fetchedMaker
    ? {
        ...fetchedMaker,
        following: knownMaker?.following ?? fetchedMaker.following,
        followersCount: knownMaker?.followersCount ?? fetchedMaker.followersCount,
        followers: knownMaker?.followers ?? fetchedMaker.followers,
        followingCount: knownMaker?.followingCount ?? fetchedMaker.followingCount,
        followingHandles: knownMaker?.followingHandles ?? fetchedMaker.followingHandles,
      }
    : knownMaker;

  const isOwnProfile =
    maker?.id === currentUser.id ||
    maker?.handle.toLowerCase() === currentUser.handle.toLowerCase();

  const userPins =
    livePosts && livePosts.length > 0
      ? livePosts
      : allPins.filter(
          (p) =>
            p.authorId === maker?.id ||
            p.authorId.toLowerCase() === (maker?.handle || targetHandle).toLowerCase()
        );

  const followersCount = maker?.followersCount ?? maker?.followers?.length ?? 0;
  const followingCount = maker?.followingCount ?? maker?.followingHandles?.length ?? 0;
  const friendsHandles = maker ? getMutualFriendsHandles(maker, makersById) : [];
  const relationship = getRelationshipStatus(currentUser, maker);
  const lastActiveText = maker?.online
    ? maker.statusText?.toLowerCase() === 'away'
      ? 'away'
      : 'active now'
    : formatLastActive(maker?.lastActive);

  if (loading && !maker) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </button>
        <p className="text-sm font-mono-tabular" style={{ color: 'var(--studio-ink-muted)' }}>
          Loading public profile…
        </p>
      </div>
    );
  }

  if (!maker) {
    return (
      <div className="max-w-4xl mx-auto py-12 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </button>
        <div
          className="rounded-2xl border p-12 text-center space-y-2"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <h2 className="font-display text-xl font-semibold">User not found</h2>
          <p className="text-sm" style={{ color: 'var(--studio-ink-muted)' }}>
            Couldn&apos;t find a profile for @{targetHandle}.
          </p>
        </div>
      </div>
    );
  }

  const nowPlayingTrack = spotifyNP?.playing ?? null;
  const robloxActivity = normalizeRobloxPresence(robloxPresence);
  const robloxGame =
    robloxActivity &&
    (robloxActivity.state === 'in_game' || robloxActivity.state === 'in_studio')
      ? robloxActivity
      : null;
  const steamGame = steamNP?.playing?.gameName ? steamNP.playing : null;
  const hasActivity = Boolean(nowPlayingTrack || robloxGame || steamGame);
  const inlineGameLabel =
    robloxGame?.inlineLabel ||
    (steamGame?.gameName ? `Playing ${steamGame.gameName}` : null) ||
    (robloxActivity?.state === 'online' ? robloxActivity.inlineLabel : null);
  const inlineSpotifyLabel =
    !inlineGameLabel && nowPlayingTrack?.isPlaying && nowPlayingTrack.trackName
      ? `Listening to ${nowPlayingTrack.trackName}`
      : null;
  const makerWithActivity: MakerProfile =
    nowPlayingTrack?.isPlaying && nowPlayingTrack.trackName
      ? {
          ...maker,
          listeningActivity: {
            trackName: nowPlayingTrack.trackName,
            artistNames: nowPlayingTrack.artistNames || nowPlayingTrack.artistName,
            albumArt: nowPlayingTrack.albumArt,
            trackUrl: nowPlayingTrack.trackUrl,
            isPlaying: true,
          },
        }
      : maker;

  const followHandlesList =
    followListMode === 'friends'
      ? friendsHandles
      : followListMode === 'followers'
      ? maker.followers || []
      : followListMode === 'following'
      ? maker.followingHandles || []
      : [];

  return (
    <div className="max-w-5xl space-y-6 pb-12">
      {/* Top Breadcrumb Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer"
          style={{
            borderColor: 'var(--studio-border)',
            backgroundColor: 'var(--studio-surface)',
          }}
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </button>

        {isOwnProfile && (
          <button
            type="button"
            onClick={onEditOwnProfile}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer"
            style={{
              borderColor: 'var(--studio-border)',
              backgroundColor: 'var(--studio-surface)',
            }}
          >
            <Pencil size={13} />
            <span>Edit my profile</span>
          </button>
        )}
      </div>

      {/* Hero Header Card */}
      <section
        className="rounded-2xl border overflow-visible relative"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {maker.bannerImage && !bannerError && (
          <div
            className="w-full h-44 sm:h-52 rounded-t-2xl overflow-hidden border-b"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <img
              src={maker.bannerImage}
              alt={`${maker.name} banner`}
              onError={() => setBannerError(true)}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex items-start gap-4 sm:gap-5">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <MakerAvatar
                  maker={makerWithActivity}
                  size="xl"
                  showOnlineDot
                  showOfflineDot
                  framed
                />
                <span
                  className="text-[10px] font-mono-tabular uppercase tracking-wider"
                  style={{
                    color: makerWithActivity.listeningActivity?.isPlaying
                      ? '#1DB954'
                      : maker.online
                      ? 'var(--studio-online)'
                      : 'var(--studio-ink-muted)',
                  }}
                >
                  {makerWithActivity.listeningActivity?.isPlaying
                    ? 'Listening'
                    : maker.online
                    ? 'Online'
                    : 'Offline'}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                    {maker.name}
                  </h1>
                  <DisplayBadgeIcon badgeId={maker.displayBadge} size={22} />
                </div>

                <div
                  className="text-xs font-mono-tabular mt-0.5 flex flex-wrap items-center gap-2"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  <span>@{maker.handle}</span>
                  {maker.online &&
                    maker.customMood &&
                    (maker.customMood.text || maker.customMood.stickerUrl) && (
                    <>
                      <span>·</span>
                      <span
                        className="inline-flex items-center gap-1.5 font-sans font-medium"
                        style={{ color: 'var(--studio-ink)' }}
                      >
                        {maker.customMood.stickerUrl && (
                          <img
                            src={maker.customMood.stickerUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 object-contain shrink-0"
                          />
                        )}
                        <span>{maker.customMood.text || 'Mood'}</span>
                      </span>
                    </>
                  )}
                  {lastActiveText && (
                    <>
                      <span>·</span>
                      <span>{lastActiveText}</span>
                    </>
                  )}
                  {(inlineGameLabel || inlineSpotifyLabel) && (
                    <>
                      <span>·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          inlineGameLabel ? 'text-rose-500' : 'text-emerald-500'
                        }`}
                      >
                        {inlineGameLabel ? <Gamepad2 size={11} /> : <Music size={11} />}
                        <span>{inlineGameLabel || inlineSpotifyLabel}</span>
                      </span>
                    </>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
                  <button
                    type="button"
                    onClick={() =>
                      setFollowListMode((m) => (m === 'friends' ? null : 'friends'))
                    }
                    className="hover:underline cursor-pointer"
                  >
                    <strong>{friendsHandles.length}</strong>{' '}
                    <span style={{ color: 'var(--studio-ink-muted)' }}>
                      {friendsHandles.length === 1 ? 'friend' : 'friends'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setFollowListMode((m) => (m === 'followers' ? null : 'followers'))
                    }
                    className="hover:underline cursor-pointer"
                  >
                    <strong>{followersCount}</strong>{' '}
                    <span style={{ color: 'var(--studio-ink-muted)' }}>
                      {followersCount === 1 ? 'follower' : 'followers'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setFollowListMode((m) => (m === 'following' ? null : 'following'))
                    }
                    className="hover:underline cursor-pointer"
                  >
                    <strong>{followingCount}</strong>{' '}
                    <span style={{ color: 'var(--studio-ink-muted)' }}>following</span>
                  </button>

                  {maker.joined && (
                    <span
                      className="inline-flex items-center gap-1"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      <Calendar size={12} />
                      <span>
                        Joined{' '}
                        {new Date(maker.joined).toLocaleDateString(undefined, {
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </span>
                  )}

                  {maker.streakDays > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                      <Flame size={13} />
                      <span>{maker.streakDays}d streak</span>
                    </span>
                  )}
                </div>

                <p className="mt-3 text-sm leading-relaxed max-w-2xl">
                  {maker.bio ? (
                    <RichBioText text={maker.bio} />
                  ) : (
                    <span style={{ color: 'var(--studio-ink-muted)' }}>No bio yet.</span>
                  )}
                </p>
              </div>
            </div>

            {!isOwnProfile && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleFollow(maker.id)}
                  title={
                    relationship === 'friends'
                      ? 'Mutual follow — click to unfollow'
                      : relationship === 'follows_you'
                      ? 'Follows you — follow back to become friends'
                      : relationship === 'following'
                      ? 'Click to unfollow'
                      : 'Follow maker'
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer border border-b-[2px] transition-[transform,opacity,background-color] duration-100 hover:opacity-90 active:translate-y-[1px] active:border-b"
                  style={{
                    borderColor:
                      relationship === 'friends'
                        ? 'color-mix(in srgb, var(--studio-online) 42%, var(--studio-border))'
                        : 'var(--studio-border)',
                    borderBottomColor:
                      relationship === 'friends'
                        ? 'color-mix(in srgb, var(--studio-online) 55%, var(--studio-border))'
                        : 'color-mix(in srgb, var(--studio-ink) 20%, var(--studio-border))',
                    backgroundColor:
                      relationship === 'friends'
                        ? 'color-mix(in srgb, var(--studio-online) 12%, var(--studio-surface))'
                        : maker.following
                        ? 'var(--studio-surface-muted)'
                        : 'var(--studio-accent)',
                    color:
                      relationship === 'friends'
                        ? 'var(--studio-online)'
                        : maker.following
                        ? 'var(--studio-ink)'
                        : 'var(--studio-accent-ink)',
                  }}
                >
                  {relationship === 'friends' ? (
                    <Users size={14} />
                  ) : maker.following ? (
                    <UserCheck size={14} />
                  ) : (
                    <UserPlus size={14} />
                  )}
                  <span>
                    {relationship === 'friends'
                      ? 'Friends'
                      : relationship === 'follows_you'
                      ? 'Follow back'
                      : maker.following
                      ? 'Following'
                      : 'Follow'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartDM(maker.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-b-[2px] text-xs font-semibold cursor-pointer transition-[transform,opacity] duration-100 hover:opacity-85 active:translate-y-[1px] active:border-b"
                  style={{
                    borderColor: 'var(--studio-border)',
                    borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
                    backgroundColor: 'var(--studio-surface)',
                  }}
                >
                  <MessageSquare size={14} />
                  <span>Message</span>
                </button>
                {onReportUser && (
                  <button
                    type="button"
                    onClick={() => onReportUser(maker)}
                    aria-label={`Report @${maker.handle}`}
                    title={`Report @${maker.handle}`}
                    className="p-2 rounded-xl border border-b-[2px] cursor-pointer transition-[transform,opacity,color] duration-100 hover:text-rose-500 active:translate-y-[1px] active:border-b"
                    style={{
                      borderColor: 'var(--studio-border)',
                      borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
                      backgroundColor: 'var(--studio-surface)',
                      color: 'var(--studio-ink-muted)',
                    }}
                  >
                    <Flag size={14} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Expandable Followers / Following Directory */}
          {followListMode && (
            <div
              className="rounded-xl border p-4 space-y-2.5"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Users size={13} />
                  <span>
                    {followListMode === 'friends'
                      ? 'Friends'
                      : followListMode === 'followers'
                      ? 'Followers'
                      : 'Following'}{' '}
                    ({followHandlesList.length})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setFollowListMode(null)}
                  className="text-[11px] hover:underline cursor-pointer"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  Close
                </button>
              </div>
              {followHandlesList.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Nobody here yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {followHandlesList.map((handle) => {
                    const person =
                      makersById[handle] ||
                      Object.values(makersById).find((m) => m.handle === handle);
                    return (
                      <button
                        key={handle}
                        type="button"
                        onClick={() => onOpenPublicProfile(handle)}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer studio-smooth hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--studio-surface)',
                          borderColor: 'var(--studio-border)',
                        }}
                      >
                        <MakerAvatar maker={person || { handle, name: handle }} size="xs" />
                        <span className="font-medium">{person?.name || `@${handle}`}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Live Activity Grid (Spotify / Roblox / Steam) */}
      {hasActivity && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {nowPlayingTrack && (
            <div className={!robloxGame && !steamGame ? 'md:col-span-2' : ''}>
              <SpotifyNowPlayingCard track={nowPlayingTrack} />
            </div>
          )}

          {robloxGame && (
            <a
              href={robloxGame.gameUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl border p-4 flex items-center gap-3 studio-smooth hover:-translate-y-0.5"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              {robloxGame.gameIconUrl ? (
                <img
                  src={robloxGame.gameIconUrl}
                  alt={robloxGame.gameName || 'Roblox'}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-rose-500/10 text-rose-500 shrink-0">
                  <Gamepad2 size={20} />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-rose-500 font-semibold">
                  {robloxGame.state === 'in_studio'
                    ? 'In Roblox Studio'
                    : 'Playing on Roblox'}
                </div>
                <div className="text-xs font-semibold truncate">
                  {robloxGame.gameName || 'Roblox'}
                </div>
                <div className="text-[11px] truncate" style={{ color: 'var(--studio-ink-muted)' }}>
                  {robloxGame.robloxUsername || maker.handle}
                </div>
              </div>
            </a>
          )}

          {steamGame && (
            <a
              href={steamGame.gameUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl border p-4 flex items-center gap-3 studio-smooth hover:-translate-y-0.5"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-sky-500/10 text-sky-500 shrink-0">
                <Gamepad2 size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-sky-500 font-semibold">
                  Playing on Steam
                </div>
                <div className="text-xs font-semibold truncate">{steamGame.gameName}</div>
                <div className="text-[11px] truncate" style={{ color: 'var(--studio-ink-muted)' }}>
                  {steamNP?.steamName || maker.handle}
                </div>
              </div>
            </a>
          )}
        </section>
      )}

      {/* Badges & Featured Track Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section
          className="lg:col-span-2 rounded-2xl border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Badges</h2>
            <span className="text-xs font-mono-tabular" style={{ color: 'var(--studio-ink-muted)' }}>
              {resolveUserBadges(maker).length} earned
            </span>
          </div>
          <BadgeInventory
            badges={resolveUserBadges(maker)}
            activeDisplayBadge={maker.displayBadge}
            interactive={false}
          />
        </section>

        {maker.spotify && (
          <section
            className="rounded-2xl border p-5 space-y-3"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <h2 className="font-display text-sm font-semibold">Featured Track</h2>
            <SpotifyEmbedCard spotifyUrl={maker.spotify} />
          </section>
        )}
      </div>

      {/* Latest Build Logs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">
            Latest Build Logs ({userPins.length})
          </h2>
        </div>

        {userPins.length === 0 ? (
          <div
            className="rounded-2xl border p-10 text-center text-sm"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink-muted)',
            }}
          >
            No build logs published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {userPins.map((pin) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => onOpenPin(pin.id)}
                className="text-left rounded-2xl border overflow-hidden studio-smooth cursor-pointer hover:-translate-y-0.5"
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="aspect-[4/3] w-full overflow-hidden">
                  <PinSpecimenVisual pin={pin} />
                </div>
                <div className="p-4">
                  <h3 className="font-display text-sm font-semibold line-clamp-1">{pin.title}</h3>
                  <p
                    className="text-xs font-mono-tabular mt-1"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {pin.category} · {pin.createdAt} · {pin.likes} likes
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
