import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Compass,
  ExternalLink,
  FlaskConical,
  Megaphone,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  FileText,
  LayoutDashboard,
} from 'lucide-react';
import {
  SEED_CHANNELS,
  SEED_DM_THREADS,
  SEED_MAKERS,
  SEED_PINS,
} from '../data/seedData';
import type {
  FeedCategory,
  MakerProfile,
  ProgressPin,
  StudioPreferences,
} from '../types/studio';
import { MakerAvatar } from './MakerAvatar';
import { BADGE_DEFINITIONS, DisplayBadgeIcon } from './UserBadges';

export function hasAdminAccess(me: MakerProfile, isLiveSession: boolean): boolean {
  if (!isLiveSession) return true;
  const role = (me.adminRole ?? '').trim().toLowerCase();
  return role === 'owner' || role === 'admin' || role === 'mod' || role === 'moderator';
}

type AdminSection = 'overview' | 'members' | 'posts' | 'prompt';

const ROLE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Member' },
  { value: 'mod', label: 'Moderator' },
  { value: 'admin', label: 'Admin' },
  { value: 'owner', label: 'Owner' },
];

const QUICK_BADGE_IDS = ['verified', 'mod', 'og', 'tester', 'beta_access', 'creator', 'supporter', 'early_supporter'];

interface AdminPanelProps {
  me: MakerProfile;
  makers: MakerProfile[];
  pins: ProgressPin[];
  preferences: StudioPreferences;
  dailyPrompt: string | null;
  isLiveSession: boolean;
  isDemoMode?: boolean;
  canReturnToLive?: boolean;
  onOpenPin: (pinId: string) => void;
  onDeletePin: (pinId: string) => void;
  onOpenPublicProfile: (handle: string) => void;
  onUpdateMemberRole: (makerId: string, adminRole: string) => Promise<boolean> | void;
  onToggleMemberBadge: (makerId: string, badgeId: string) => Promise<boolean> | void;
  onUpdateDailyPrompt: (prompt: string | null) => void;
  onUpdatePreferences: (patch: Partial<StudioPreferences>) => void;
  onEnterDemo?: () => void;
  onExitDemo?: () => void;
  onResetDemo?: () => void;
  onOpenExplore?: () => void;
}

export function AdminPanel({
  me,
  makers,
  pins,
  preferences,
  dailyPrompt,
  isLiveSession,
  isDemoMode = false,
  canReturnToLive = false,
  onOpenPin,
  onDeletePin,
  onOpenPublicProfile,
  onUpdateMemberRole,
  onToggleMemberBadge,
  onUpdateDailyPrompt,
  onUpdatePreferences,
  onEnterDemo,
  onExitDemo,
  onResetDemo,
  onOpenExplore,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [memberQuery, setMemberQuery] = useState('');
  const [postQuery, setPostQuery] = useState('');
  const [postCategory, setPostCategory] = useState<FeedCategory>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [badgePickerMakerId, setBadgePickerMakerId] = useState<string | null>(null);
  const [promptDraft, setPromptDraft] = useState(dailyPrompt ?? '');
  const [promptSaved, setPromptSaved] = useState(false);

  const authorized = hasAdminAccess(me, isLiveSession);

  const stats = useMemo(() => {
    const onlineCount = makers.filter((m) => m.online).length;
    const totalLikes = pins.reduce((acc, p) => acc + p.likes, 0);
    const totalComments = pins.reduce((acc, p) => acc + p.comments.length, 0);
    return {
      members: makers.length,
      online: onlineCount,
      posts: pins.length,
      engagement: totalLikes + totalComments,
    };
  }, [makers, pins]);

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    const sorted = [...makers].sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    if (!q) return sorted;
    return sorted.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.handle.toLowerCase().includes(q) ||
        (m.adminRole ?? '').toLowerCase().includes(q)
    );
  }, [makers, memberQuery]);

  const filteredPosts = useMemo(() => {
    const q = postQuery.trim().toLowerCase();
    return [...pins]
      .filter((p) => {
        if (postCategory !== 'all' && p.category !== postCategory) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.note.toLowerCase().includes(q) ||
          p.authorId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.timestampMs - a.timestampMs);
  }, [pins, postQuery, postCategory]);

  const makersById = useMemo(
    () => Object.fromEntries(makers.map((m) => [m.id, m])),
    [makers]
  );

  if (!authorized) {
    return (
      <div
        className="p-5 rounded-xl border space-y-2"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} style={{ color: 'var(--studio-ink-muted)' }} />
          <h2 className="font-display text-base font-semibold">Admin access required</h2>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
          Your account doesn&apos;t have moderator or admin permissions on Progress. Access is
          verified by the server when signed in.
        </p>
      </div>
    );
  }

  const handleSavePrompt = () => {
    const trimmed = promptDraft.trim();
    onUpdateDailyPrompt(trimmed.length > 0 ? trimmed : null);
    setPromptSaved(true);
    window.setTimeout(() => setPromptSaved(false), 1800);
  };

  const tabs: { id: AdminSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'posts', label: 'Posts', icon: FileText },
    { id: 'prompt', label: 'Daily Prompt', icon: Megaphone },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck size={17} style={{ color: 'var(--studio-accent)' }} />
            <h2 className="font-display text-lg font-semibold">Admin Panel</h2>
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--studio-ink-muted)' }}>
            {isLiveSession
              ? `Signed in as @${me.handle} · ${me.adminRole || 'admin'} · Actions are checked by the server`
              : isDemoMode
              ? 'Demo sandbox mode · Changes apply locally in this browser'
              : 'Live site (guest preview) · Sign in as an admin to edit live data'}
          </p>
        </div>
      </div>

      {/* Section Switcher */}
      <div
        className="flex flex-wrap items-center gap-1 p-1 rounded-xl border w-fit"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
        role="tablist"
        aria-label="Admin panel sections"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--studio-surface)' : 'transparent',
                color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
              }}
            >
              <Icon size={13} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Members', value: stats.members },
              { label: 'Online now', value: stats.online },
              { label: 'Posts', value: stats.posts },
              { label: 'Likes & comments', value: stats.engagement },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl border"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                  {item.label}
                </div>
                <div className="font-mono-tabular text-xl font-semibold mt-1">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <div
            className="p-4 rounded-xl border space-y-3"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold">Daily Prompt & Q&A</div>
              <button
                type="button"
                onClick={() =>
                  onUpdatePreferences({ showPromptBanner: !preferences.showPromptBanner })
                }
                className="px-3 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: preferences.showPromptBanner
                    ? 'var(--studio-ink)'
                    : 'transparent',
                  color: preferences.showPromptBanner
                    ? 'var(--studio-surface)'
                    : 'var(--studio-ink)',
                }}
              >
                {preferences.showPromptBanner ? 'Visible' : 'Hidden'}
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
              {dailyPrompt
                ? `Current Q&A prompt: “${dailyPrompt}”`
                : 'Using the default daily Q&A prompt on the Explore page.'}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSection('members')}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                Manage members
              </button>
              <button
                type="button"
                onClick={() => setSection('posts')}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                Review posts
              </button>
              <button
                type="button"
                onClick={() => setSection('prompt')}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                Edit daily prompt
              </button>
            </div>
          </div>

          {/* Demo Sandbox Card (below everything in Overview) */}
          <div
            className="p-4 rounded-xl border space-y-3.5"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
            data-testid="admin-demo-card"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical size={15} style={{ color: 'var(--studio-accent)' }} />
                <h3 className="text-xs font-semibold">Demo sandbox</h3>
              </div>
              <span
                className="text-[11px] font-mono-tabular"
                style={{
                  color: isDemoMode ? 'var(--studio-online)' : 'var(--studio-ink-muted)',
                }}
              >
                {isDemoMode ? 'Active now' : 'Available'}
              </span>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
              {isDemoMode
                ? 'Viewing the local demo sandbox with sample makers, posts, channels, DMs, and watch rooms. Changes stay saved locally in this browser.'
                : isLiveSession
                ? 'Preview the full app with sample makers, posts, channels, and DMs in a local sandbox without changing anything on the live site.'
                : 'You are browsing the real live site with actual posts and users. Open the demo sandbox to try sample makers, chat, and DMs locally.'}
            </p>

            {/* Sample Cast Preview */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center -space-x-2">
                {SEED_MAKERS.slice(0, 7).map((maker) => (
                  <div
                    key={maker.id}
                    title={`${maker.name} (@${maker.handle})`}
                    className="rounded-full ring-2"
                    style={{ ['--tw-ring-color' as string]: 'var(--studio-surface-muted)' }}
                  >
                    <MakerAvatar maker={maker} size="xs" />
                  </div>
                ))}
              </div>
              <span
                className="text-[11px] font-mono-tabular"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {SEED_MAKERS.length} sample makers · {SEED_PINS.length} posts · {SEED_CHANNELS.length} channels · {SEED_DM_THREADS.length} DM threads
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {!isDemoMode ? (
                onEnterDemo && (
                  <button
                    type="button"
                    onClick={onEnterDemo}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      color: 'var(--studio-accent-ink)',
                    }}
                  >
                    <FlaskConical size={13} />
                    <span>Open demo</span>
                  </button>
                )
              ) : (
                <>
                  {(canReturnToLive || Boolean(onExitDemo)) && onExitDemo && (
                    <button
                      type="button"
                      onClick={onExitDemo}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-ink)',
                      }}
                    >
                      <span>Back to live site</span>
                    </button>
                  )}
                  {onOpenExplore && (
                    <button
                      type="button"
                      onClick={onOpenExplore}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--studio-surface)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <Compass size={13} />
                      <span>Explore feed</span>
                    </button>
                  )}
                  {onResetDemo && (
                    <button
                      type="button"
                      onClick={onResetDemo}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--studio-surface)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <RotateCcw size={13} />
                      <span>Reset demo data</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MEMBERS */}
      {section === 'members' && (
        <div className="space-y-4">
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl border"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <Search size={14} style={{ color: 'var(--studio-ink-muted)' }} />
            <input
              type="search"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Search members by name, @handle, or role..."
              aria-label="Search members"
              className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
            />
          </div>

          <div
            className="divide-y rounded-xl border overflow-visible"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            {filteredMembers.length === 0 ? (
              <div
                className="p-6 text-center text-xs"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                No members match “{memberQuery}”.
              </div>
            ) : (
              filteredMembers.map((member) => {
                const isSelf = member.id === me.id;
                const badgeOpen = badgePickerMakerId === member.id;
                const currentBadges = new Set(member.badges ?? []);
                return (
                  <div
                    key={member.id}
                    className="p-3.5 space-y-2.5"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MakerAvatar maker={member} size="md" showOnlineDot />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate flex items-center gap-1">
                            <span className="truncate">{member.name}</span>
                            <DisplayBadgeIcon badgeId={member.displayBadge} size={13} />
                          </div>
                          <div
                            className="text-[11px] font-mono-tabular truncate"
                            style={{ color: 'var(--studio-ink-muted)' }}
                          >
                            @{member.handle} · {member.online ? 'online' : 'offline'} ·{' '}
                            {member.streakDays}d streak
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Role for ${member.handle}`}
                          value={(member.adminRole ?? '').toLowerCase()}
                          onChange={(e) => onUpdateMemberRole(member.id, e.target.value)}
                          disabled={isSelf && isLiveSession}
                          className="px-2.5 py-1.5 rounded-lg border text-xs bg-transparent cursor-pointer disabled:opacity-50"
                          style={{
                            borderColor: 'var(--studio-border)',
                            color: 'var(--studio-ink)',
                            backgroundColor: 'var(--studio-surface-muted)',
                          }}
                        >
                          {ROLE_OPTIONS.map((opt) => (
                            <option
                              key={opt.value || 'member'}
                              value={opt.value}
                              style={{ color: '#111', backgroundColor: '#fff' }}
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            setBadgePickerMakerId(badgeOpen ? null : member.id)
                          }
                          aria-expanded={badgeOpen}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                          style={{
                            borderColor: 'var(--studio-border)',
                            backgroundColor: badgeOpen
                              ? 'var(--studio-surface-muted)'
                              : 'transparent',
                          }}
                        >
                          <Award size={12} />
                          <span>Badges</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenPublicProfile(member.handle)}
                          aria-label={`Open ${member.handle} profile`}
                          title="Open public profile"
                          className="p-1.5 rounded-lg border studio-smooth cursor-pointer"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          <ExternalLink size={12} />
                        </button>
                      </div>
                    </div>

                    {badgeOpen && (
                      <div
                        className="p-2.5 rounded-lg border flex flex-wrap gap-1.5"
                        style={{
                          backgroundColor: 'var(--studio-surface-muted)',
                          borderColor: 'var(--studio-border)',
                        }}
                      >
                        {QUICK_BADGE_IDS.map((badgeId) => {
                          const def = BADGE_DEFINITIONS[badgeId];
                          if (!def) return null;
                          const has = currentBadges.has(badgeId);
                          return (
                            <button
                              key={badgeId}
                              type="button"
                              onClick={() => onToggleMemberBadge(member.id, badgeId)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium studio-smooth cursor-pointer whitespace-nowrap"
                              style={{
                                borderColor: has
                                  ? 'var(--studio-accent)'
                                  : 'var(--studio-border)',
                                backgroundColor: has
                                  ? 'var(--studio-surface)'
                                  : 'transparent',
                                color: has
                                  ? 'var(--studio-ink)'
                                  : 'var(--studio-ink-muted)',
                              }}
                            >
                              {has && <Check size={11} style={{ color: 'var(--studio-accent)' }} />}
                              <span>{def.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* POSTS */}
      {section === 'posts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex-1 min-w-[200px] flex items-center gap-2 px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <Search size={14} style={{ color: 'var(--studio-ink-muted)' }} />
              <input
                type="search"
                value={postQuery}
                onChange={(e) => setPostQuery(e.target.value)}
                placeholder="Search posts by title or author..."
                aria-label="Search posts"
                className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter posts by category"
              value={postCategory}
              onChange={(e) => setPostCategory(e.target.value as FeedCategory)}
              className="px-3 py-2 rounded-xl border text-xs cursor-pointer"
              style={{
                borderColor: 'var(--studio-border)',
                backgroundColor: 'var(--studio-surface-muted)',
                color: 'var(--studio-ink)',
              }}
            >
              <option value="all" style={{ color: '#111', backgroundColor: '#fff' }}>
                All categories
              </option>
              <option value="development" style={{ color: '#111', backgroundColor: '#fff' }}>
                Development
              </option>
              <option value="creative" style={{ color: '#111', backgroundColor: '#fff' }}>
                Creative
              </option>
              <option value="random" style={{ color: '#111', backgroundColor: '#fff' }}>
                Random
              </option>
            </select>
          </div>

          <div
            className="divide-y rounded-xl border"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            {filteredPosts.length === 0 ? (
              <div
                className="p-6 text-center text-xs"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                No posts match your current filter.
              </div>
            ) : (
              filteredPosts.map((pin) => {
                const author = makersById[pin.authorId];
                const confirming = confirmDeleteId === pin.id;
                return (
                  <div
                    key={pin.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenPin(pin.id)}
                        className="text-xs font-semibold truncate block text-left hover:underline cursor-pointer max-w-full"
                      >
                        {pin.title}
                      </button>
                      <div
                        className="text-[11px] font-mono-tabular truncate mt-0.5"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        @{author?.handle ?? pin.authorId} · {pin.category} · {pin.createdAt} ·{' '}
                        {pin.likes} likes
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenPin(pin.id)}
                        className="px-2.5 py-1.5 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                        style={{ borderColor: 'var(--studio-border)' }}
                      >
                        Open
                      </button>

                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onDeletePin(pin.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-700 cursor-pointer whitespace-nowrap"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap"
                            style={{ borderColor: 'var(--studio-border)' }}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(pin.id)}
                          aria-label={`Delete ${pin.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium text-red-600 hover:bg-red-500/10 studio-smooth cursor-pointer whitespace-nowrap"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          <Trash2 size={12} />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* DAILY PROMPT */}
      {section === 'prompt' && (
        <div className="space-y-4">
          <div
            className="p-4 rounded-xl border space-y-3"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div className="text-xs font-semibold">Q&A & Prompt 2 Controls (Turn on/off for everyone)</div>
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--studio-ink)' }}>Q&A (Prompt 1)</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = preferences.showQAPrompt === false ? true : false;
                    onUpdatePreferences({ showQAPrompt: next, showPromptBanner: true });
                  }}
                  className="px-3 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: preferences.showQAPrompt !== false
                      ? 'var(--studio-ink)'
                      : 'transparent',
                    color: preferences.showQAPrompt !== false
                      ? 'var(--studio-surface)'
                      : 'var(--studio-ink)',
                  }}
                >
                  {preferences.showQAPrompt !== false ? 'Enabled for Everyone' : 'Disabled'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--studio-ink)' }}>Prompt 2 (Watch Together Live)</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = preferences.showPrompt2 === false ? true : false;
                    onUpdatePreferences({ showPrompt2: next, showPromptBanner: true });
                  }}
                  className="px-3 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: preferences.showPrompt2 !== false
                      ? 'var(--studio-ink)'
                      : 'transparent',
                    color: preferences.showPrompt2 !== false
                      ? 'var(--studio-surface)'
                      : 'var(--studio-ink)',
                  }}
                >
                  {preferences.showPrompt2 !== false ? 'Enabled for Everyone' : 'Disabled'}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-daily-prompt" className="text-xs font-semibold">
              Daily prompt question
            </label>
            <textarea
              id="admin-daily-prompt"
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              rows={3}
              maxLength={180}
              placeholder="What small detail did you simplify today that immediately felt smoother?"
              className="w-full p-3 rounded-xl border text-xs leading-relaxed focus:outline-none resize-none"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-ink)',
              }}
            />
            <div
              className="flex items-center justify-between text-[11px] font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              <span>Appears in the Explore Q&A banner</span>
              <span>{promptDraft.length}/180</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSavePrompt}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              {promptSaved && <Check size={13} />}
              <span>{promptSaved ? 'Updated' : 'Update prompt'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPromptDraft('');
                onUpdateDailyPrompt(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <RotateCcw size={13} />
              <span>Reset to default</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
