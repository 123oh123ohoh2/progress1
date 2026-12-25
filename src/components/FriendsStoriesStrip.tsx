import { useMemo } from 'react';
import { Gamepad2, Phone, Plus, Tv, UserPlus } from 'lucide-react';
import type { MakerProfile, StudioStory } from '../types/studio';
import {
  buildFriendsStripOrder,
  formatFriendPresenceSubtitle,
  groupStoriesByAuthor,
  hasUnviewedStories,
} from '../utils/stories';
import { MakerAvatar } from './MakerAvatar';
import { SpotifyGlyph } from './SpotifyNowPlayingCard';

interface FriendsStoriesStripProps {
  currentUser: MakerProfile;
  makers: MakerProfile[];
  stories: StudioStory[];
  viewedStoryIds: Record<string, number>;
  canPostStory?: boolean;
  onOpenStoryComposer: () => void;
  onOpenStoryViewer: (authorHandle: string) => void;
  onOpenMaker: (makerId: string) => void;
  onOpenOnlineList?: () => void;
}

const IG_STORY_GRADIENT =
  'conic-gradient(from 210deg, #FEDA75 0deg, #FA7E1E 65deg, #F53855 130deg, #D62976 195deg, #962FBF 260deg, #4F5BD5 315deg, #FEDA75 360deg)';

export function FriendsStoriesStrip({
  currentUser,
  makers,
  stories,
  viewedStoryIds,
  canPostStory = true,
  onOpenStoryComposer,
  onOpenStoryViewer,
  onOpenMaker,
  onOpenOnlineList,
}: FriendsStoriesStripProps) {
  const storiesByHandle = useMemo(() => groupStoriesByAuthor(stories), [stories]);
  const myKey = currentUser.handle.trim().toLowerCase();
  const myStories = storiesByHandle.get(myKey) ?? [];
  const myHasUnviewed = hasUnviewedStories(myStories, viewedStoryIds);

  const orderedFriends = useMemo(
    () => buildFriendsStripOrder(makers, currentUser, storiesByHandle, viewedStoryIds),
    [makers, currentUser, storiesByHandle, viewedStoryIds]
  );

  const renderActivityCornerBadge = (friend: MakerProfile) => {
    if (friend.listeningActivity?.isPlaying) {
      const isIdle = friend.presenceState === 'idle';
      return (
        <span
          title={`Listening to ${friend.listeningActivity.trackName}`}
          className="absolute bottom-0.5 right-0.5 w-5 h-5 aspect-square rounded-full border-2 shadow-xs"
          style={{
            backgroundColor: isIdle ? '#F59E0B' : 'var(--studio-online)',
            borderColor: 'var(--studio-bg)',
          }}
        />
      );
    }
    if (friend.watchActivity?.partyCode) {
      return (
        <span
          title={`Watching ${friend.watchActivity.mediaTitle || friend.watchActivity.partyTitle}`}
          className="absolute bottom-0.5 right-0.5 w-5 h-5 aspect-square rounded-full flex items-center justify-center border-2 shadow-xs"
          style={{
            backgroundColor: 'var(--studio-accent)',
            color: 'var(--studio-accent-ink)',
            borderColor: 'var(--studio-bg)',
          }}
        >
          <Tv size={10} strokeWidth={2.4} />
        </span>
      );
    }
    if (friend.callActivity?.callId) {
      return (
        <span
          title={`In ${friend.callActivity.label}`}
          className="absolute bottom-0.5 right-0.5 w-5 h-5 aspect-square rounded-full flex items-center justify-center text-white border-2 shadow-xs"
          style={{
            backgroundColor: 'var(--studio-online)',
            borderColor: 'var(--studio-bg)',
          }}
        >
          <Phone size={10} strokeWidth={2.5} />
        </span>
      );
    }
    if (
      friend.robloxActivity &&
      (friend.robloxActivity.state === 'in_game' || friend.robloxActivity.state === 'in_studio')
    ) {
      return (
        <span
          title={friend.robloxActivity.gameName || 'In Roblox'}
          className="absolute bottom-0.5 right-0.5 w-5 h-5 aspect-square rounded-full flex items-center justify-center text-white bg-[#16a34a] border-2 shadow-xs"
          style={{ borderColor: 'var(--studio-bg)' }}
        >
          <Gamepad2 size={10} strokeWidth={2.4} />
        </span>
      );
    }
    if (friend.online) {
      const isIdle = friend.presenceState === 'idle';
      return (
        <span
          title={isIdle ? 'Idle' : 'Online'}
          className="absolute bottom-0.5 right-0.5 w-5 h-5 aspect-square rounded-full border-2 shadow-xs"
          style={{
            backgroundColor: isIdle ? '#F59E0B' : 'var(--studio-online)',
            borderColor: 'var(--studio-bg)',
          }}
        />
      );
    }
    return null;
  };

  return (
    <section
      data-testid="friends-stories-strip"
      aria-label="Friends and stories"
      className="space-y-2.5"
    >
      {/* Clean Roblox Home-style section heading */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="font-display text-sm font-bold tracking-tight">
            Friends
          </h2>
          <span
            className="text-xs font-mono-tabular"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            {orderedFriends.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenStoryComposer}
          data-testid="add-story-header-btn"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer studio-smooth hover:opacity-80 whitespace-nowrap"
          style={{ color: 'var(--studio-ink-muted)' }}
          title="Stories are coming soon"
        >
          <span>Stories</span>
          <span aria-hidden="true">·</span>
          <span style={{ color: 'var(--studio-accent)' }} className="font-semibold">
            Coming soon
          </span>
        </button>
      </div>

      {/* Horizontal Scroll Row: Your Story + Mutual Friends */}
      <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {/* Slot 1: Your Story */}
        <div className="flex flex-col items-center shrink-0 w-[96px]">
          <div className="relative w-[90px] h-[90px] aspect-square shrink-0">
            <button
              type="button"
              onClick={() =>
                myStories.length > 0
                  ? onOpenStoryViewer(currentUser.handle)
                  : onOpenStoryComposer()
              }
              aria-label={
                myStories.length > 0 ? 'View your story' : 'Add to your story'
              }
              data-testid="your-story-tile"
              className="w-[90px] h-[90px] aspect-square rounded-full p-[3px] flex items-center justify-center transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
              style={{
                background:
                  myStories.length > 0
                    ? myHasUnviewed
                      ? IG_STORY_GRADIENT
                      : 'var(--studio-border)'
                    : 'var(--studio-border)',
              }}
            >
              <span
                className="w-full h-full aspect-square rounded-full p-[2px] flex items-center justify-center"
                style={{ backgroundColor: 'var(--studio-bg)' }}
              >
                <MakerAvatar
                  maker={currentUser}
                  size="story"
                  showListeningRing={false}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenStoryComposer();
              }}
              aria-label="Add new story"
              title={canPostStory ? 'Add a new story' : 'Sign in to post a story'}
              data-testid="your-story-plus-btn"
              className="absolute bottom-0.5 right-0.5 w-6 h-6 aspect-square rounded-full flex items-center justify-center border-[3px] cursor-pointer shadow-xs transition-transform duration-150 hover:scale-110"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
                borderColor: 'var(--studio-bg)',
              }}
            >
              <Plus size={12} strokeWidth={3} />
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              myStories.length > 0
                ? onOpenStoryViewer(currentUser.handle)
                : onOpenStoryComposer()
            }
            className="mt-1.5 w-full text-center cursor-pointer"
          >
            <div className="text-xs font-medium truncate leading-tight">
              Your story
            </div>
            <div
              className="text-[11px] truncate leading-tight mt-0.5 font-medium"
              style={{
                color: 'var(--studio-ink-muted)',
              }}
            >
              Coming soon
            </div>
          </button>
        </div>

        {/* Friend Tiles (Roblox Home Circular Cards + Instagram Story Rings) */}
        {orderedFriends.map((friend) => {
          const friendKey = friend.handle.trim().toLowerCase();
          const friendStories = storiesByHandle.get(friendKey) ?? [];
          const hasStories = friendStories.length > 0;
          const unviewed = hasUnviewedStories(friendStories, viewedStoryIds);
          const subtitle = formatFriendPresenceSubtitle(friend);

          const renderInlineActivityIcon = (
            kind?: 'spotify' | 'watch' | 'call' | 'roblox'
          ) => {
            if (!kind) return null;
            if (kind === 'spotify') {
              return <SpotifyGlyph size={10} className="text-[#1DB954] shrink-0" />;
            }
            if (kind === 'watch') {
              return (
                <Tv
                  size={10}
                  className="shrink-0"
                  style={{ color: 'var(--studio-accent)' }}
                />
              );
            }
            if (kind === 'call') {
              return (
                <Phone
                  size={10}
                  className="shrink-0"
                  style={{ color: 'var(--studio-online)' }}
                />
              );
            }
            return <Gamepad2 size={10} className="text-[#16a34a] shrink-0" />;
          };

          const handleTileClick = () => {
            if (hasStories) {
              onOpenStoryViewer(friend.handle);
            } else {
              onOpenMaker(friend.id);
            }
          };

          const subtitleColor =
            subtitle.tone === 'spotify'
              ? '#1DB954'
              : subtitle.tone === 'online'
              ? 'var(--studio-online)'
              : subtitle.tone === 'accent'
              ? 'var(--studio-accent)'
              : 'var(--studio-ink-muted)';

          return (
            <div
              key={friend.id}
              data-testid={`friend-tile-${friendKey}`}
              className="flex flex-col items-center shrink-0 w-[96px]"
            >
              <div className="relative w-[90px] h-[90px] aspect-square shrink-0">
                <button
                  type="button"
                  onClick={handleTileClick}
                  aria-label={
                    hasStories
                      ? `View ${friend.name}'s story`
                      : `View ${friend.name}'s profile`
                  }
                  className="w-[90px] h-[90px] aspect-square rounded-full p-[3px] flex items-center justify-center transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
                  style={{
                    background: unviewed
                      ? IG_STORY_GRADIENT
                      : hasStories
                      ? 'var(--studio-border)'
                      : 'transparent',
                  }}
                >
                  <span
                    className="w-full h-full aspect-square rounded-full p-[2px] flex items-center justify-center"
                    style={{ backgroundColor: 'var(--studio-bg)' }}
                  >
                    <MakerAvatar
                      maker={friend}
                      size="story"
                      showListeningRing={false}
                    />
                  </span>
                </button>
                {renderActivityCornerBadge(friend)}
              </div>

              <button
                type="button"
                onClick={() => onOpenMaker(friend.id)}
                title={`View @${friend.handle}'s profile`}
                className="mt-1.5 w-full text-center cursor-pointer hover:opacity-80 studio-smooth"
              >
                <div className="text-xs font-medium truncate leading-tight">
                  {friend.name}
                </div>
                <div
                  className="text-[11px] leading-tight mt-0.5 font-medium flex items-center justify-center gap-1 min-w-0"
                  style={{ color: subtitleColor }}
                >
                  {renderInlineActivityIcon(subtitle.activityKind)}
                  <span className="truncate">{subtitle.text}</span>
                </div>
              </button>
            </div>
          );
        })}

        {/* Helpful inline prompt when user has 0 mutual friends */}
        {orderedFriends.length === 0 && (
          <div
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border self-center ml-1 max-w-xs"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                color: 'var(--studio-ink-muted)',
              }}
            >
              <UserPlus size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold leading-snug">
                No mutual friends yet
              </div>
              <div
                className="text-[11px] leading-snug"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Follow makers who follow you back to see them & their stories here.
              </div>
            </div>
            {onOpenOnlineList && (
              <button
                type="button"
                onClick={onOpenOnlineList}
                className="px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold shrink-0 cursor-pointer hover:opacity-85"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface-muted)',
                }}
              >
                People
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
