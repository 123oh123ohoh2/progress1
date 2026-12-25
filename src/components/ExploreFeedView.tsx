import { useEffect, useMemo, useState } from 'react';
import { Columns3, Play, Plus, RotateCcw } from 'lucide-react';
import { DAILY_PROMPT, LIVE_EVENT } from '../data/seedData';
import { DAILY_PROMPT_MASCOT, EMPTY_STATE_MASCOT } from '../data/stickers';
import type {
  FeedCategory,
  MakerProfile,
  ProgressPin,
  SavedBoard,
  StudioPreferences,
  StudioStory,
} from '../types/studio';
import {
  buildFeedHighlights,
  distributeFeedMasonryColumns,
  filterHighlights,
  interleaveFeedItems,
} from '../utils/feedHighlights';
import { filterPins, getMasonryGapClass } from '../utils/studioLogic';
import { FriendsStoriesStrip } from './FriendsStoriesStrip';
import { HighlightCard } from './HighlightCard';
import { PinCard } from './PinCard';
import { BADGE_DEFINITIONS } from './UserBadges';

const LIKED_HIGHLIGHTS_KEY = 'progress:liked-highlights:v1';

interface ExploreFeedViewProps {
  pins: ProgressPin[];
  makersById: Record<string, MakerProfile>;
  makers: MakerProfile[];
  currentUser: MakerProfile;
  stories: StudioStory[];
  viewedStoryIds: Record<string, number>;
  canPostStory?: boolean;
  boards: SavedBoard[];
  activeCategory: FeedCategory;
  searchQuery: string;
  preferences: StudioPreferences;
  dailyPromptQuestion?: string | null;
  loading?: boolean;
  onSelectCategory: (category: FeedCategory) => void;
  onChangeColumns: (cols: 2 | 3 | 4 | 5) => void;
  onResetSearch: () => void;
  onOpenPin: (pinId: string) => void;
  onToggleLike: (pinId: string) => void;
  onQuickSave: (pinId: string) => void;
  onOpenMaker: (makerId: string) => void;
  onOpenComposer: () => void;
  onJoinWatchTogether: () => void;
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
  boards,
  activeCategory,
  searchQuery,
  preferences,
  dailyPromptQuestion,
  loading = false,
  onSelectCategory,
  onChangeColumns,
  onResetSearch,
  onOpenPin,
  onToggleLike,
  onQuickSave,
  onOpenMaker,
  onOpenComposer,
  onJoinWatchTogether,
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

  const handleToggleHighlightLike = (id: string) => {
    setLikedHighlightIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filteredPins = useMemo(
    () => filterPins(pins, makersById, activeCategory, searchQuery),
    [pins, makersById, activeCategory, searchQuery]
  );

  const allHighlights = useMemo(
    () =>
      buildFeedHighlights(
        makersById,
        (badgeId) => BADGE_DEFINITIONS[badgeId]?.label
      ),
    [makersById]
  );

  const filteredHighlights = useMemo(
    () => filterHighlights(allHighlights, makersById, activeCategory, searchQuery),
    [allHighlights, makersById, activeCategory, searchQuery]
  );

  const feedItems = useMemo(
    () => interleaveFeedItems(filteredPins, filteredHighlights),
    [filteredPins, filteredHighlights]
  );

  const columns = useMemo(
    () => distributeFeedMasonryColumns(feedItems, preferences.masonryColumns),
    [feedItems, preferences.masonryColumns]
  );

  const gapClass = getMasonryGapClass(preferences.cardDensity);

  return (
    <div className="space-y-5">
      {/* Roblox Home-style Friends Strip + Instagram Stories Tray */}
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

      {/* Q&A & Live Event Strip */}
      {preferences.showPromptBanner && (preferences.showQAPrompt !== false || preferences.showPrompt2 !== false) ? (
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
                  {DAILY_PROMPT.dateLabel}
                </span>
                <span
                  className="font-mono-tabular"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {DAILY_PROMPT.responsesCount} logged today
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={DAILY_PROMPT_MASCOT}
                    alt="Q&A companion"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 object-contain shrink-0 sticker-outline-safe hidden sm:block"
                  />
                  <p className="font-display text-base font-semibold tracking-tight leading-snug">
                    {dailyPromptQuestion || DAILY_PROMPT.question}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenComposer}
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
                <span className="font-semibold" style={{ color: 'var(--studio-online)' }}>
                  Watch Together Live
                </span>
                <span
                  className="font-mono-tabular"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {LIVE_EVENT.attendees} watching
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold truncate">
                    {LIVE_EVENT.title}
                  </div>
                  <div
                    className="text-xs truncate mt-0.5"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    Hosted by {LIVE_EVENT.host}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onJoinWatchTogether}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border shrink-0 studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: 'var(--studio-surface-muted)',
                  }}
                >
                  <Play size={12} className="fill-current" />
                  <span>Join Room</span>
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Filter Tabs + Pinterest Column Density Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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

        <div className="flex items-center gap-2 text-xs">
          <span
            className="font-mono-tabular hidden sm:inline"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            {filteredPins.length} pins
            {filteredHighlights.length > 0 ? ` · ${filteredHighlights.length} live highlights` : ''}
          </span>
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
          <div className="hidden lg:flex items-start w-full" style={{ gap: preferences.cardDensity === 'compact' ? '0.875rem' : '1.25rem' }}>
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
                      onJoinStream={onJoinWatchTogether}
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
            {feedItems.map((entry) =>
              entry.kind === 'highlight' ? (
                <HighlightCard
                  key={entry.id}
                  item={entry.highlight}
                  maker={makersById[entry.highlight.makerId]}
                  radiusPreset={preferences.cardRadius}
                  liked={likedHighlightIds.includes(entry.id)}
                  onToggleLike={handleToggleHighlightLike}
                  onOpenMaker={onOpenMaker}
                  onJoinStream={onJoinWatchTogether}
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
                  onOpenPin={onOpenPin}
                  onToggleLike={onToggleLike}
                  onQuickSave={onQuickSave}
                  onOpenMaker={onOpenMaker}
                />
              )
            )}
          </div>
        </>
      )}
    </div>
  );
}
