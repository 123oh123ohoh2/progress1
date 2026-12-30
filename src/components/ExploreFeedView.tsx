import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns3,
  MessageSquareText,
  Play,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { DAILY_PROMPT, LIVE_EVENT } from '../data/seedData';
import { DAILY_PROMPT_MASCOT, EMPTY_STATE_MASCOT } from '../data/stickers';
import type {
  FeedCategory,
  MakerProfile,
  ProgressPin,
  SavedBoard,
  StudioPreferences,
  StudioStory,
  WatchParty,
} from '../types/studio';
import type { CommentingPresenceUser } from '../utils/commentPresence';
import {
  buildFeedHighlights,
  distributeFeedMasonryColumns,
  filterHighlights,
  interleaveFeedItems,
} from '../utils/feedHighlights';
import {
  FEED_PAGE_SIZE,
  filterPinsByTopic,
  getNextVisibleCount,
} from '../utils/listWindowing';
import { filterPins, getMasonryGapClass } from '../utils/studioLogic';
import { ErrorStateScreen } from './ErrorStateScreen';
import { FriendsStoriesStrip } from './FriendsStoriesStrip';
import { HighlightCard } from './HighlightCard';
import { NewYearEventBanner } from './NewYearEventBanner';
import { PinCard } from './PinCard';
import { BADGE_DEFINITIONS } from './UserBadges';

const LIKED_HIGHLIGHTS_KEY = 'progress:liked-highlights:v1';

export interface ActiveVoiceRoomSummary {
  id: string;
  name: string;
  memberCount: number;
  memberHandles: string[];
}

interface ExploreFeedViewProps {
  pins: ProgressPin[];
  makersById: Record<string, MakerProfile>;
  makers: MakerProfile[];
  currentUser: MakerProfile;
  stories: StudioStory[];
  viewedStoryIds: Record<string, number>;
  canPostStory?: boolean;
  isDemoMode?: boolean;
  boards: SavedBoard[];
  activeCategory: FeedCategory;
  activeTopic?: string | null;
  searchQuery: string;
  preferences: StudioPreferences;
  dailyPromptQuestion?: string | null;
  promptAnswersCount?: number;
  liveWatchParties?: WatchParty[];
  watchViewerCountsByRoom?: Record<string, number>;
  activeVoiceRooms?: ActiveVoiceRoomSummary[];
  commentersByPinId?: Record<string, CommentingPresenceUser[]>;
  loading?: boolean;
  loadError?: boolean;
  onRetryLoad?: () => void;
  onSelectCategory: (category: FeedCategory) => void;
  onSelectTopic?: (topic: string | null) => void;
  onChangeColumns: (cols: 2 | 3 | 4 | 5) => void;
  onResetSearch: () => void;
  onOpenPin: (pinId: string) => void;
  onToggleLike: (pinId: string) => void;
  onQuickSave: (pinId: string) => void;
  onOpenMaker: (makerId: string) => void;
  onOpenComposer: () => void;
  onAnswerDailyPrompt?: () => void;
  onOpenPromptThread?: () => void;
  onJoinWatchTogether: (partyCode?: string) => void;
  onJoinVoiceChannel?: (channelId: string) => void;
  onOpenStoryComposer: () => void;
  onOpenStoryViewer: (authorHandle: string) => void;
  onOpenOnlineList?: () => void;
}

const CATEGORIES: { id: FeedCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'following', label: 'Following' },
  { id: 'development', label: 'Development' },
  { id: 'creative', label: 'Creative' },
  { id: 'random', label: 'Random' },
];

export function ExploreFeedView({
  pins,
  makersById,
  makers,
  currentUser,
  stories,
  viewedStoryIds,
  canPostStory = true,
  isDemoMode = false,
  boards,
  activeCategory,
  activeTopic = null,
  searchQuery,
  preferences,
  dailyPromptQuestion,
  promptAnswersCount = 0,
  liveWatchParties = [],
  watchViewerCountsByRoom = {},
  activeVoiceRooms: _activeVoiceRooms = [],
  commentersByPinId = {},
  loading = false,
  loadError = false,
  onRetryLoad,
  onSelectCategory,
  onSelectTopic,
  onChangeColumns,
  onResetSearch,
  onOpenPin,
  onToggleLike,
  onQuickSave,
  onOpenMaker,
  onOpenComposer,
  onAnswerDailyPrompt,
  onOpenPromptThread,
  onJoinWatchTogether,
  onJoinVoiceChannel: _onJoinVoiceChannel,
  onOpenStoryComposer,
  onOpenStoryViewer,
  onOpenOnlineList,
}: ExploreFeedViewProps) {
  const [likedHighlightIds, setLikedHighlightIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(LIKED_HIGHLIGHTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  });

  const [visibleCount, setVisibleCount] = useState<number>(FEED_PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LIKED_HIGHLIGHTS_KEY,
        JSON.stringify(likedHighlightIds)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [likedHighlightIds]);

  useEffect(() => {
    setVisibleCount(FEED_PAGE_SIZE);
  }, [activeCategory, activeTopic, searchQuery]);

  const handleToggleHighlightLike = (id: string) => {
    setLikedHighlightIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const categoryFilteredPins = useMemo(
    () => filterPins(pins, makersById, activeCategory, searchQuery),
    [pins, makersById, activeCategory, searchQuery]
  );

  const filteredPins = useMemo(
    () => filterPinsByTopic(categoryFilteredPins, activeTopic),
    [categoryFilteredPins, activeTopic]
  );

  const allHighlights = useMemo(
    () =>
      buildFeedHighlights(
        makersById,
        (badgeId) => BADGE_DEFINITIONS[badgeId]?.label,
        isDemoMode
      ),
    [makersById, isDemoMode]
  );

  const filteredHighlights = useMemo(() => {
    if (activeTopic) return [];
    return filterHighlights(allHighlights, makersById, activeCategory, searchQuery);
  }, [allHighlights, makersById, activeCategory, searchQuery, activeTopic]);

  const feedItems = useMemo(
    () => interleaveFeedItems(filteredPins, filteredHighlights),
    [filteredPins, filteredHighlights]
  );

  const visibleItems = useMemo(
    () => feedItems.slice(0, visibleCount),
    [feedItems, visibleCount]
  );
  const hasMoreItems = visibleItems.length < feedItems.length;

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMoreItems || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((curr) =>
            getNextVisibleCount(curr, feedItems.length, FEED_PAGE_SIZE)
          );
        }
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreItems, feedItems.length]);

  const columns = useMemo(
    () => distributeFeedMasonryColumns(visibleItems, preferences.masonryColumns),
    [visibleItems, preferences.masonryColumns]
  );

  const gapClass = getMasonryGapClass(preferences.cardDensity);

  const featuredWatch = useMemo(() => {
    return (
      liveWatchParties
        .filter((p) => !p.ended)
        .map((p) => ({
          party: p,
          viewers: watchViewerCountsByRoom[p.code] ?? 0,
        }))
        .find((entry) => entry.viewers > 0 || entry.party.playback?.isPlaying) ?? null
    );
  }, [liveWatchParties, watchViewerCountsByRoom]);

  return (
    <div className="space-y-5">
      {/* New Year Event Banner */}
      {preferences.showEvent !== false && (
        <NewYearEventBanner onLogNewYearPost={onOpenComposer} />
      )}

      {/* Friends Strip + Stories Tray */}
      <FriendsStoriesStrip
        currentUser={currentUser}
        makers={makers}
        stories={stories}
        viewedStoryIds={viewedStoryIds}
        canPostStory={canPostStory}
        onOpenStoryComposer={onOpenStoryComposer}
        onOpenStoryViewer={onOpenStoryViewer}
        onOpenMaker={onOpenMaker}
        onOpenOnlineList={onOpenOnlineList}
      />

      {/* Q&A Shared Thread & Live Theater Strip */}
      {preferences.showPromptBanner &&
      (preferences.showQAPrompt !== false || preferences.showPrompt2 !== false) ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {preferences.showQAPrompt !== false && (
            <div
              className={
                preferences.showPrompt2 !== false
                  ? 'lg:col-span-7 rounded-2xl border p-4 flex flex-col justify-between gap-3'
                  : 'lg:col-span-12 rounded-2xl border p-4 flex flex-col justify-between gap-3'
              }
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className="font-mono-tabular font-medium"
                  style={{ color: 'var(--studio-accent)' }}
                >
                  {isDemoMode ? DAILY_PROMPT.dateLabel : 'Daily Studio Prompt'}
                </span>
                <button
                  type="button"
                  onClick={onOpenPromptThread}
                  className="font-mono-tabular hover:underline underline-offset-2 cursor-pointer"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {promptAnswersCount} {promptAnswersCount === 1 ? 'answer' : 'answers'}
                </button>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onOpenPromptThread}
                  className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-85 studio-smooth"
                >
                  <img
                    src={DAILY_PROMPT_MASCOT}
                    alt="Q&A companion"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 object-contain shrink-0 sticker-outline-safe hidden sm:block"
                  />
                  <p className="font-display text-base font-semibold tracking-tight leading-snug">
                    {dailyPromptQuestion || DAILY_PROMPT.question}
                  </p>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {onOpenPromptThread && (
                    <button
                      type="button"
                      onClick={onOpenPromptThread}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold shrink-0 studio-smooth cursor-pointer whitespace-nowrap"
                      style={{
                        borderColor: 'var(--studio-border)',
                        backgroundColor: 'var(--studio-surface-muted)',
                      }}
                    >
                      <MessageSquareText size={13} />
                      <span>Thread ({promptAnswersCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onAnswerDailyPrompt ?? onOpenComposer}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 studio-smooth cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      color: 'var(--studio-accent-ink)',
                    }}
                  >
                    <Plus size={14} />
                    <span>Log Answer</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {preferences.showPrompt2 !== false && (
            <div
              className={
                preferences.showQAPrompt !== false
                  ? 'lg:col-span-5 rounded-2xl border p-4 flex flex-col justify-between gap-3'
                  : 'lg:col-span-12 rounded-2xl border p-4 flex flex-col justify-between gap-3'
              }
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className="font-semibold"
                  style={{
                    color: featuredWatch
                      ? 'var(--studio-online)'
                      : 'var(--studio-ink-muted)',
                  }}
                >
                  {featuredWatch || isDemoMode
                    ? 'Watch Together Live'
                    : 'Watch Together'}
                </span>
                {(featuredWatch || isDemoMode) && (
                  <span
                    className="font-mono-tabular"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {featuredWatch
                      ? `${featuredWatch.viewers || 1} watching`
                      : `${LIVE_EVENT.attendees} watching`}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold truncate">
                    {featuredWatch
                      ? featuredWatch.party.title
                      : isDemoMode
                      ? LIVE_EVENT.title
                      : 'Co-watch & studio theater'}
                  </div>
                  <div
                    className="text-xs truncate mt-0.5"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {featuredWatch
                      ? `Hosted by ${featuredWatch.party.hostName}`
                      : isDemoMode
                      ? `Hosted by ${LIVE_EVENT.host}`
                      : 'Sync YouTube or video with friends'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJoinWatchTogether(featuredWatch?.party.code)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border shrink-0 studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: 'var(--studio-surface-muted)',
                  }}
                >
                  <Play size={12} className="fill-current" />
                  <span>{featuredWatch || isDemoMode ? 'Join Room' : 'Open Theater'}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Filter Tabs + Pinterest Column Density Toolbar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 max-w-full">
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl border overflow-x-auto max-w-full"
              role="tablist"
              aria-label="Filter progress pins by category"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              {CATEGORIES.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectCategory(cat.id)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: active ? 'var(--studio-ink)' : 'transparent',
                      color: active ? 'var(--studio-surface)' : 'var(--studio-ink-muted)',
                    }}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {activeTopic && onSelectTopic && (
              <button
                type="button"
                onClick={() => onSelectTopic(null)}
                className="inline-flex items-center gap-1 text-xs font-mono-tabular hover:underline underline-offset-4 cursor-pointer"
                style={{ color: 'var(--studio-accent)' }}
              >
                <span>#{activeTopic}</span>
                <X size={12} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            {preferences.theme !== 'legacy' && (
              <div
                className="hidden md:inline-flex items-center gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                }}
                aria-label="Masonry columns"
              >
                <Columns3 size={13} className="mx-1.5 opacity-60" aria-hidden="true" />
                {([2, 3, 4, 5] as const).map((colCount) => {
                  const active = preferences.masonryColumns === colCount;
                  return (
                    <button
                      key={colCount}
                      type="button"
                      onClick={() => onChangeColumns(colCount)}
                      aria-label={`${colCount} masonry columns`}
                      aria-pressed={active}
                      className="w-7 h-7 rounded-lg font-mono-tabular text-xs font-medium studio-smooth cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--studio-surface-muted)' : 'transparent',
                        color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                      }}
                    >
                      {colCount}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pinterest Staggered Masonry Grid */}
      {loading && feedItems.length === 0 ? (
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          aria-label="Loading live posts"
        >
          {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border overflow-hidden animate-pulse"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div
                className={idx % 3 === 0 ? 'h-56' : idx % 2 === 0 ? 'h-44' : 'h-36'}
                style={{ backgroundColor: 'var(--studio-surface-muted)' }}
              />
              <div className="p-3.5 space-y-2">
                <div
                  className="h-3.5 w-3/4 rounded"
                  style={{ backgroundColor: 'var(--studio-surface-muted)' }}
                />
                <div
                  className="h-3 w-1/2 rounded"
                  style={{ backgroundColor: 'var(--studio-surface-muted)' }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : loadError && feedItems.length === 0 && onRetryLoad ? (
        <ErrorStateScreen retrying={loading} onRetry={onRetryLoad} />
      ) : feedItems.length === 0 ? (
        <div
          className="rounded-2xl border p-12 text-center space-y-3"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <img
            src={EMPTY_STATE_MASCOT}
            alt="Curious companion cat"
            referrerPolicy="no-referrer"
            className="w-20 h-20 mx-auto object-contain sticker-outline-safe"
          />
          <p className="font-display text-lg font-semibold">No matching build pins</p>
          <p className="text-sm" style={{ color: 'var(--studio-ink-muted)' }}>
            Try clearing your search query or switching back to All categories.
          </p>
          <button
            type="button"
            onClick={onResetSearch}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
            style={{
              backgroundColor: 'var(--studio-accent)',
              color: 'var(--studio-accent-ink)',
            }}
          >
            <RotateCcw size={13} />
            <span>Reset Filters</span>
          </button>
        </div>
      ) : (
        <>
          {/* Responsive mobile/tablet fallback columns, desktop exact masonry */}
          <div
            className="hidden lg:flex items-start w-full"
            style={{ gap: preferences.cardDensity === 'compact' ? '0.875rem' : '1.25rem' }}
          >
            {columns.map((colItems, colIdx) => (
              <div key={colIdx} className={`flex-1 min-w-0 flex flex-col ${gapClass}`}>
                {colItems.map((entry) =>
                  entry.kind === 'highlight' ? (
                    <HighlightCard
                      key={entry.id}
                      item={entry.highlight}
                      maker={makersById[entry.highlight.makerId]}
                      radiusPreset={preferences.cardRadius}
                      liked={likedHighlightIds.includes(entry.id)}
                      onToggleLike={handleToggleHighlightLike}
                      onOpenMaker={onOpenMaker}
                      onJoinStream={() => onJoinWatchTogether(entry.highlight.partyCode)}
                    />
                  ) : (
                    <PinCard
                      key={entry.id}
                      pin={entry.pin}
                      author={makersById[entry.pin.authorId]}
                      boards={boards}
                      radiusPreset={preferences.cardRadius}
                      densityPreset={preferences.cardDensity}
                      showCaptions={preferences.showCardCaptions}
                      activeCommenters={commentersByPinId[entry.pin.id]}
                      onOpenPin={onOpenPin}
                      onToggleLike={onToggleLike}
                      onQuickSave={onQuickSave}
                      onOpenMaker={onOpenMaker}
                    />
                  )
                )}
              </div>
            ))}
          </div>

          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:hidden ${gapClass}`}>
            {visibleItems.map((entry) =>
              entry.kind === 'highlight' ? (
                <HighlightCard
                  key={entry.id}
                  item={entry.highlight}
                  maker={makersById[entry.highlight.makerId]}
                  radiusPreset={preferences.cardRadius}
                  liked={likedHighlightIds.includes(entry.id)}
                  onToggleLike={handleToggleHighlightLike}
                  onOpenMaker={onOpenMaker}
                  onJoinStream={() => onJoinWatchTogether(entry.highlight.partyCode)}
                />
              ) : (
                <PinCard
                  key={entry.id}
                  pin={entry.pin}
                  author={makersById[entry.pin.authorId]}
                  boards={boards}
                  radiusPreset={preferences.cardRadius}
                  densityPreset={preferences.cardDensity}
                  showCaptions={preferences.showCardCaptions}
                  activeCommenters={commentersByPinId[entry.pin.id]}
                  onOpenPin={onOpenPin}
                  onToggleLike={onToggleLike}
                  onQuickSave={onQuickSave}
                  onOpenMaker={onOpenMaker}
                />
              )
            )}
          </div>

          {hasMoreItems && (
            <div ref={loadMoreRef} className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((curr) =>
                    getNextVisibleCount(curr, feedItems.length, FEED_PAGE_SIZE)
                  )
                }
                className="px-4 py-2 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer"
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                Show more ({feedItems.length - visibleItems.length} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
