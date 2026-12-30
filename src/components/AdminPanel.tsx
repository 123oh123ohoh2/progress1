import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Check,
  Clock,
  Compass,
  ExternalLink,
  FileText,
  Flag,
  FlaskConical,
  Hammer,
  LayoutDashboard,
  Lock,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  Wrench,
  X,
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
import {
  formatCooldownRemaining,
  formatShortAgo,
  normalizeHintColor,
  type AdminNotifyPayload,
  type AnnouncementTone,
  type HintPopupColor,
  type MaintenanceConfig,
  type ReportStatus,
  type SiteAnnouncement,
  type UserReport,
} from '../utils/adminSuite';
import { MakerAvatar } from './MakerAvatar';
import { BADGE_DEFINITIONS, DisplayBadgeIcon } from './UserBadges';

export function hasAdminAccess(me: MakerProfile, isLiveSession: boolean): boolean {
  if (!isLiveSession) return true;
  const role = (me.adminRole ?? '').trim().toLowerCase();
  return role === 'owner' || role === 'admin' || role === 'mod' || role === 'moderator';
}

export function isOwnerRole(me: MakerProfile, isLiveSession: boolean): boolean {
  if (!isLiveSession) return true;
  const role = (me.adminRole ?? '').trim().toLowerCase();
  return role === 'owner';
}

const HINT_COLORS: {
  id: HintPopupColor;
  label: string;
  hex: string;
  softBg: string;
  border: string;
}[] = [
  {
    id: 'blue',
    label: 'Blue',
    hex: '#2563eb',
    softBg: 'rgba(37, 99, 235, 0.14)',
    border: 'rgba(37, 99, 235, 0.45)',
  },
  {
    id: 'yellow',
    label: 'Yellow',
    hex: '#d97706',
    softBg: 'rgba(250, 204, 21, 0.22)',
    border: 'rgba(217, 119, 6, 0.5)',
  },
  {
    id: 'red',
    label: 'Red',
    hex: '#dc2626',
    softBg: 'rgba(220, 38, 38, 0.14)',
    border: 'rgba(220, 38, 38, 0.45)',
  },
  {
    id: 'green',
    label: 'Green',
    hex: '#16a34a',
    softBg: 'rgba(22, 163, 74, 0.14)',
    border: 'rgba(22, 163, 74, 0.45)',
  },
];

type AdminSection = 'overview' | 'members' | 'posts' | 'prompt' | 'notify';

const ROLE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Member' },
  { value: 'mod', label: 'Moderator' },
  { value: 'admin', label: 'Admin' },
  { value: 'owner', label: 'Owner' },
];

const QUICK_BADGE_IDS = [
  'verified',
  'mod',
  'og',
  'tester',
  'beta_access',
  'creator',
  'supporter',
  'early_supporter',
];

interface AdminPanelProps {
  me: MakerProfile;
  makers: MakerProfile[];
  pins: ProgressPin[];
  preferences: StudioPreferences;
  dailyPrompt: string | null;
  maintenance: MaintenanceConfig;
  announcement: SiteAnnouncement | null;
  reports: UserReport[];
  reportsLoading?: boolean;
  sentNotifications: AdminNotifyPayload[];
  everyoneCooldownUntilMs?: number;
  isLiveSession: boolean;
  isDemoMode?: boolean;
  canReturnToLive?: boolean;
  onOpenPin: (pinId: string) => void;
  onDeletePin: (pinId: string) => void;
  onOpenPublicProfile: (handle: string) => void;
  onUpdateMemberRole: (makerId: string, adminRole: string) => Promise<boolean> | void;
  onToggleMemberBadge: (makerId: string, badgeId: string) => Promise<boolean> | void;
  onToggleMemberLock: (makerId: string, locked: boolean, reason?: string) => void;
  onToggleMemberBan: (makerId: string, banned: boolean, reason?: string) => void;
  onUpdateDailyPrompt: (prompt: string | null) => void;
  onUpdatePreferences: (patch: Partial<StudioPreferences>) => void;
  onUpdateMaintenance: (enabled: boolean) => void;
  onUpdateAnnouncement: (announcement: {
    enabled: boolean;
    title: string;
    body?: string;
    tone: AnnouncementTone;
    dismissible: boolean;
  } | null) => void;
  onSendNotification: (payload: {
    header: string;
    body?: string;
    recipients: 'everyone' | string[];
    asSystem?: boolean;
  }) => void;
  onUpdateReportStatus: (reportId: string, status: ReportStatus) => void;
  onRefreshReports?: () => void;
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
  maintenance,
  announcement,
  reports,
  reportsLoading = false,
  sentNotifications,
  everyoneCooldownUntilMs = 0,
  isLiveSession,
  isDemoMode = false,
  canReturnToLive = false,
  onOpenPin,
  onDeletePin,
  onOpenPublicProfile,
  onUpdateMemberRole,
  onToggleMemberBadge,
  onToggleMemberLock,
  onToggleMemberBan,
  onUpdateDailyPrompt,
  onUpdatePreferences,
  onUpdateMaintenance,
  onUpdateAnnouncement,
  onSendNotification,
  onUpdateReportStatus,
  onRefreshReports,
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

  // Lock / Ban inline action state
  const [modAction, setModAction] = useState<{
    makerId: string;
    kind: 'lock' | 'ban';
  } | null>(null);
  const [modReason, setModReason] = useState('');

  // Daily prompt state
  const [promptDraft, setPromptDraft] = useState(dailyPrompt ?? '');
  const [promptSaved, setPromptSaved] = useState(false);

  // Reports viewer state (inside Overview)
  const [reportsOpen, setReportsOpen] = useState(false);
  const [reportFilter, setReportFilter] = useState<'open' | 'all' | 'resolved'>('open');

  // Hint pop up state
  const [annTitle, setAnnTitle] = useState(announcement?.title ?? '');
  const [annBody, setAnnBody] = useState(announcement?.body ?? '');
  const [annTone, setAnnTone] = useState<HintPopupColor>(
    normalizeHintColor(announcement?.tone)
  );
  const [annDismissible, setAnnDismissible] = useState(
    announcement?.dismissible !== false
  );
  const [annSaved, setAnnSaved] = useState(false);

  // Notify tab state
  const [notifyHeader, setNotifyHeader] = useState('');
  const [notifyBody, setNotifyBody] = useState('');
  const [notifyEveryone, setNotifyEveryone] = useState(true);
  const [notifyUserQuery, setNotifyUserQuery] = useState('');
  const [notifySelectedHandles, setNotifySelectedHandles] = useState<string[]>([]);
  const [notifyAsSystem, setNotifyAsSystem] = useState(true);
  const [notifySentFlash, setNotifySentFlash] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const authorized = hasAdminAccess(me, isLiveSession);
  const isOwner = isOwnerRole(me, isLiveSession);
  const everyoneCooldownRemainingMs =
    !isOwner && everyoneCooldownUntilMs > nowMs
      ? everyoneCooldownUntilMs - nowMs
      : 0;
  const everyoneOnCooldown = everyoneCooldownRemainingMs > 0;

  useEffect(() => {
    if (isOwner || everyoneCooldownUntilMs <= Date.now()) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= everyoneCooldownUntilMs) {
        window.clearInterval(id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOwner, everyoneCooldownUntilMs]);

  useEffect(() => {
    if (everyoneOnCooldown && notifyEveryone) {
      setNotifyEveryone(false);
    }
  }, [everyoneOnCooldown, notifyEveryone]);

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
  );

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return reports;
    if (reportFilter === 'open') return reports.filter((r) => r.status === 'open');
    return reports.filter((r) => r.status !== 'open');
  }, [reports, reportFilter]);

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

  const notifySearchMatches = useMemo(() => {
    const q = notifyUserQuery.trim().toLowerCase();
    const sorted = [...makers].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted.slice(0, 8);
    return sorted
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) || m.handle.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [makers, notifyUserQuery]);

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

  const makersByHandle = useMemo(() => {
    const map = new Map<string, MakerProfile>();
    makers.forEach((m) => map.set(m.handle.toLowerCase(), m));
    return map;
  }, [makers]);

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

  const handlePublishAnnouncement = () => {
    const title = annTitle.trim();
    if (!title) return;
    onUpdateAnnouncement({
      enabled: true,
      title,
      body: annBody.trim() || undefined,
      tone: annTone,
      dismissible: annDismissible,
    });
    setAnnSaved(true);
    window.setTimeout(() => setAnnSaved(false), 1800);
  };

  const handleToggleNotifyUser = (handle: string) => {
    const norm = handle.trim().toLowerCase();
    setNotifyEveryone(false);
    setNotifySelectedHandles((prev) => {
      if (prev.includes(norm)) {
        const next = prev.filter((h) => h !== norm);
        return next;
      }
      return [...prev, norm];
    });
  };

  const handleSubmitNotification = (e: React.FormEvent) => {
    e.preventDefault();
    const header = notifyHeader.trim();
    if (!header) return;
    const isTargetingEveryone =
      notifyEveryone || (!everyoneOnCooldown && notifySelectedHandles.length === 0);
    if (isTargetingEveryone && everyoneOnCooldown) return;
    if (!isTargetingEveryone && notifySelectedHandles.length === 0) return;

    const recipients: 'everyone' | string[] = isTargetingEveryone
      ? 'everyone'
      : notifySelectedHandles;
    onSendNotification({
      header,
      body: notifyBody.trim() || undefined,
      recipients,
      asSystem: isOwner ? notifyAsSystem : false,
    });
    setNotifyHeader('');
    setNotifyBody('');
    setNotifyUserQuery('');
    setNotifySentFlash(true);
    window.setTimeout(() => setNotifySentFlash(false), 2200);
  };

  const tabs: {
    id: AdminSection;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: LayoutDashboard,
      badge: openReportsCount > 0 ? openReportsCount : undefined,
    },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'posts', label: 'Posts', icon: FileText },
    { id: 'prompt', label: 'Daily Prompt', icon: Megaphone },
    { id: 'notify', label: 'Notify', icon: Bell },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck size={17} style={{ color: 'var(--studio-accent)' }} />
            <h2 className="font-display text-lg font-semibold">Admin Panel</h2>
            {maintenance.enabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                <Wrench size={10} />
                Maintenance ON
              </span>
            )}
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
              {tab.badge !== undefined && (
                <span className="ml-0.5 px-1.5 py-0 rounded-full text-[10px] font-mono-tabular bg-rose-600 text-white">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-5">
          {/* Stats Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Members', value: stats.members },
              { label: 'Online now', value: stats.online },
              { label: 'Posts', value: stats.posts },
              { label: 'Likes & comments', value: stats.engagement },
              {
                label: 'Open reports',
                value: openReportsCount,
                highlight: openReportsCount > 0,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl border"
                style={{
                  backgroundColor: item.highlight
                    ? 'rgba(225, 29, 72, 0.08)'
                    : 'var(--studio-surface-muted)',
                  borderColor: item.highlight
                    ? 'rgba(225, 29, 72, 0.35)'
                    : 'var(--studio-border)',
                }}
              >
                <div
                  className="text-[11px]"
                  style={{
                    color: item.highlight ? '#e11d48' : 'var(--studio-ink-muted)',
                  }}
                >
                  {item.label}
                </div>
                <div
                  className="font-mono-tabular text-xl font-semibold mt-1"
                  style={item.highlight ? { color: '#e11d48' } : undefined}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* View Reports Card */}
          <div
            className="p-4 rounded-xl border space-y-3"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flag
                  size={15}
                  className={openReportsCount > 0 ? 'text-rose-500' : 'opacity-70'}
                />
                <div className="text-xs font-semibold">User Reports</div>
                {openReportsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-600 text-white font-mono-tabular">
                    {openReportsCount} open
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {onRefreshReports && (
                  <button
                    type="button"
                    onClick={onRefreshReports}
                    disabled={reportsLoading}
                    aria-label="Refresh reports"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap disabled:opacity-50"
                    style={{
                      borderColor: 'var(--studio-border)',
                      backgroundColor: 'var(--studio-surface-muted)',
                    }}
                  >
                    <RefreshCw size={12} className={reportsLoading ? 'animate-spin' : ''} />
                    <span>Refresh</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReportsOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: reportsOpen
                      ? 'var(--studio-accent)'
                      : 'var(--studio-border)',
                    backgroundColor: reportsOpen
                      ? 'var(--studio-accent)'
                      : 'var(--studio-surface-muted)',
                    color: reportsOpen
                      ? 'var(--studio-accent-ink)'
                      : 'var(--studio-ink)',
                  }}
                >
                  <Flag size={12} />
                  <span>{reportsOpen ? 'Hide reports' : 'View reports'}</span>
                </button>
              </div>
            </div>

            {!reportsOpen ? (
              <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
                {reports.length === 0
                  ? 'No user reports have been submitted yet.'
                  : `${openReportsCount} open · ${reports.length - openReportsCount} resolved or dismissed. Click "View reports" to review details.`}
              </p>
            ) : (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['open', 'resolved', 'all'] as const).map((filterKey) => {
                    const active = reportFilter === filterKey;
                    const count =
                      filterKey === 'open'
                        ? openReportsCount
                        : filterKey === 'resolved'
                        ? reports.length - openReportsCount
                        : reports.length;
                    return (
                      <button
                        key={filterKey}
                        type="button"
                        onClick={() => setReportFilter(filterKey)}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold capitalize studio-smooth cursor-pointer"
                        style={{
                          borderColor: active
                            ? 'var(--studio-ink)'
                            : 'var(--studio-border)',
                          backgroundColor: active
                            ? 'var(--studio-ink)'
                            : 'transparent',
                          color: active
                            ? 'var(--studio-surface)'
                            : 'var(--studio-ink-muted)',
                        }}
                      >
                        {filterKey} ({count})
                      </button>
                    );
                  })}
                </div>

                {filteredReports.length === 0 ? (
                  <div
                    className="p-5 rounded-xl border text-center text-xs"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                      color: 'var(--studio-ink-muted)',
                    }}
                  >
                    No {reportFilter === 'all' ? '' : `${reportFilter} `}reports to show.
                  </div>
                ) : (
                  <div
                    className="divide-y rounded-xl border overflow-hidden"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    {filteredReports.map((rep) => (
                      <div
                        key={rep.id}
                        className="p-3.5 space-y-2"
                        style={{
                          backgroundColor:
                            rep.status === 'open'
                              ? 'var(--studio-surface)'
                              : 'var(--studio-surface-muted)',
                          borderColor: 'var(--studio-border)',
                        }}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border"
                                style={{
                                  borderColor: 'var(--studio-border)',
                                  backgroundColor: 'var(--studio-surface-muted)',
                                }}
                              >
                                {rep.targetType}
                              </span>
                              <span className="text-xs font-semibold truncate">
                                {rep.targetLabel}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                                  rep.status === 'open'
                                    ? 'bg-rose-500/15 text-rose-500'
                                    : rep.status === 'resolved'
                                    ? 'bg-emerald-500/15 text-emerald-600'
                                    : 'bg-zinc-500/15 text-zinc-500'
                                }`}
                              >
                                {rep.status}
                              </span>
                            </div>
                            <div
                              className="text-[11px] font-mono-tabular"
                              style={{ color: 'var(--studio-ink-muted)' }}
                            >
                              {rep.room ? `#${rep.room} · ` : ''}
                              Reason: <strong className="font-semibold">{rep.reason}</strong> · Reported by @{rep.reporterHandle} · {formatShortAgo(rep.createdAtMs)}
                            </div>
                            {rep.messageBody && (
                              <div
                                className="mt-1 px-2.5 py-1.5 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap"
                                style={{
                                  backgroundColor: 'var(--studio-surface-muted)',
                                  borderColor: 'var(--studio-border)',
                                }}
                              >
                                {rep.messageBody}
                              </div>
                            )}
                            {rep.details && (
                              <p
                                className="text-xs leading-relaxed pt-0.5 whitespace-pre-wrap"
                                style={{ color: 'var(--studio-ink)' }}
                              >
                                “{rep.details}”
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {rep.targetType === 'pin' && (
                              <button
                                type="button"
                                onClick={() => onOpenPin(rep.targetId)}
                                className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer studio-smooth hover:opacity-80"
                                style={{ borderColor: 'var(--studio-border)' }}
                              >
                                Open post
                              </button>
                            )}
                            {rep.targetHandle && (
                              <button
                                type="button"
                                onClick={() => onOpenPublicProfile(rep.targetHandle!)}
                                className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer studio-smooth hover:opacity-80"
                                style={{ borderColor: 'var(--studio-border)' }}
                              >
                                Profile
                              </button>
                            )}
                            {rep.targetType === 'pin' &&
                              pins.some((p) => p.id === rep.targetId) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeletePin(rep.targetId);
                                    onUpdateReportStatus(rep.id, 'resolved');
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer studio-smooth"
                                >
                                  Delete post
                                </button>
                              )}
                            {rep.status === 'open' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onUpdateReportStatus(rep.id, 'resolved')}
                                  className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold text-emerald-600 border-emerald-500/40 hover:bg-emerald-500/10 cursor-pointer studio-smooth"
                                >
                                  Resolve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onUpdateReportStatus(rep.id, 'dismissed')}
                                  className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer studio-smooth hover:opacity-80"
                                  style={{
                                    borderColor: 'var(--studio-border)',
                                    color: 'var(--studio-ink-muted)',
                                  }}
                                >
                                  Dismiss
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onUpdateReportStatus(rep.id, 'open')}
                                className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer studio-smooth hover:opacity-80"
                                style={{ borderColor: 'var(--studio-border)' }}
                              >
                                Reopen
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Site Controls: Maintenance Mode (Owner only) + Hint pop up */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Maintenance Mode — Owner Only, Single Button */}
            <div
              className="p-4 rounded-xl border flex flex-col justify-between gap-3"
              style={{
                borderColor: maintenance.enabled
                  ? '#eab308'
                  : 'var(--studio-border)',
                backgroundColor: maintenance.enabled
                  ? 'rgba(250, 204, 21, 0.14)'
                  : 'transparent',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wrench
                    size={15}
                    className={
                      maintenance.enabled ? 'text-amber-600' : 'opacity-70'
                    }
                  />
                  <div>
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <span>Maintenance Mode</span>
                      {!isOwner && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                          style={{
                            borderColor: 'var(--studio-border)',
                            color: 'var(--studio-ink-muted)',
                          }}
                        >
                          Owner only
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[11px]"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      {isOwner
                        ? 'Shows a top yellow banner overriding everything.'
                        : 'Only the owner can toggle maintenance mode.'}
                    </div>
                  </div>
                </div>
              </div>

              {isOwner ? (
                <button
                  type="button"
                  onClick={() => onUpdateMaintenance(!maintenance.enabled)}
                  className="w-full py-2.5 px-4 rounded-xl border text-xs font-bold uppercase tracking-wide studio-smooth cursor-pointer"
                  style={{
                    borderColor: maintenance.enabled ? '#000000' : 'var(--studio-border)',
                    backgroundColor: maintenance.enabled
                      ? '#facc15'
                      : 'var(--studio-surface-muted)',
                    color: maintenance.enabled ? '#000000' : 'var(--studio-ink)',
                  }}
                >
                  {maintenance.enabled
                    ? 'Disable Maintenance Mode'
                    : 'Enable Maintenance Mode'}
                </button>
              ) : (
                <div
                  className="px-3 py-2 rounded-lg border text-[11px] font-medium"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: 'var(--studio-surface-muted)',
                    color: 'var(--studio-ink-muted)',
                  }}
                >
                  Status:{' '}
                  <strong style={{ color: 'var(--studio-ink)' }}>
                    {maintenance.enabled ? 'ON' : 'OFF'}
                  </strong>
                </div>
              )}
            </div>

            {/* Hint pop up */}
            <div
              className="p-4 rounded-xl border space-y-3"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Megaphone
                    size={15}
                    style={{ color: 'var(--studio-accent)' }}
                  />
                  <div>
                    <div className="text-xs font-semibold">Hint pop up</div>
                    <div
                      className="text-[11px]"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      Cute compact banner shown across the site
                    </div>
                  </div>
                </div>
                {announcement?.enabled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600">
                    Live
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  maxLength={120}
                  placeholder="Hint pop up text..."
                  aria-label="Hint pop up title"
                  className="w-full px-3 py-2 rounded-lg border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                />
                <input
                  type="text"
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  maxLength={240}
                  placeholder="Optional little extra note..."
                  aria-label="Hint pop up note"
                  className="w-full px-3 py-2 rounded-lg border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {HINT_COLORS.map((c) => {
                      const active = annTone === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setAnnTone(c.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer studio-smooth"
                          style={{
                            borderColor: active ? c.border : 'var(--studio-border)',
                            backgroundColor: active ? c.softBg : 'transparent',
                            color: active ? c.hex : 'var(--studio-ink-muted)',
                          }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{c.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annDismissible}
                      onChange={(e) => setAnnDismissible(e.target.checked)}
                      className="w-3.5 h-3.5"
                    />
                    <span style={{ color: 'var(--studio-ink-muted)' }}>
                      Dismissible
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handlePublishAnnouncement}
                  disabled={!annTitle.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer studio-smooth disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  {annSaved && <Check size={12} />}
                  <span>
                    {annSaved
                      ? 'Published'
                      : announcement?.enabled
                      ? 'Update hint'
                      : 'Publish hint'}
                  </span>
                </button>
                {announcement?.enabled && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateAnnouncement(null);
                      setAnnTitle('');
                      setAnnBody('');
                    }}
                    className="px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer studio-smooth hover:opacity-80"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    Clear hint
                  </button>
                )}
              </div>
            </div>
          </div>

          <div
            className="p-4 rounded-xl border space-y-3"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold">Daily Prompt &amp; Q&amp;A</div>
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
              <button
                type="button"
                onClick={() => setSection('notify')}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                Send notification
              </button>
            </div>
          </div>

          {/* Demo Sandbox Card */}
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
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px]"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink-muted)',
            }}
          >
            <span>
              Locked users are read-only. Banned users lose access immediately.
            </span>
          </div>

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
                const isLocked = Boolean(member.locked);
                const isBanned = Boolean(member.banned);
                const activeMod =
                  modAction && modAction.makerId === member.id ? modAction : null;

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
                          <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                            <span className="truncate">{member.name}</span>
                            <DisplayBadgeIcon badgeId={member.displayBadge} size={13} />
                            {isLocked && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                <Lock size={9} />
                                Locked
                              </span>
                            )}
                            {isBanned && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-600 text-white">
                                <Hammer size={9} />
                                Banned
                              </span>
                            )}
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

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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

                        {/* Lock Button (Reddish) */}
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => {
                            if (isLocked) {
                              onToggleMemberLock(member.id, false);
                              if (activeMod?.kind === 'lock') setModAction(null);
                            } else {
                              setModReason(member.moderationReason ?? '');
                              setModAction(
                                activeMod?.kind === 'lock'
                                  ? null
                                  : { makerId: member.id, kind: 'lock' }
                              );
                            }
                          }}
                          aria-label={
                            isLocked
                              ? `Unlock @${member.handle}`
                              : `Lock @${member.handle}`
                          }
                          title={
                            isSelf
                              ? "You can't lock yourself"
                              : isLocked
                              ? 'Unlock member'
                              : 'Lock member (read-only)'
                          }
                          className="p-1.5 rounded-lg border studio-smooth cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          style={{
                            borderColor: isLocked
                              ? '#dc2626'
                              : 'rgba(220, 38, 38, 0.4)',
                            backgroundColor: isLocked
                              ? '#dc2626'
                              : 'rgba(220, 38, 38, 0.1)',
                            color: isLocked ? '#ffffff' : '#dc2626',
                          }}
                        >
                          {isLocked ? <Unlock size={13} /> : <Lock size={13} />}
                        </button>

                        {/* Ban Hammer Button (Reddish) */}
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => {
                            if (isBanned) {
                              onToggleMemberBan(member.id, false);
                              if (activeMod?.kind === 'ban') setModAction(null);
                            } else {
                              setModReason(member.moderationReason ?? '');
                              setModAction(
                                activeMod?.kind === 'ban'
                                  ? null
                                  : { makerId: member.id, kind: 'ban' }
                              );
                            }
                          }}
                          aria-label={
                            isBanned
                              ? `Unban @${member.handle}`
                              : `Ban @${member.handle}`
                          }
                          title={
                            isSelf
                              ? "You can't ban yourself"
                              : isBanned
                              ? 'Unban member'
                              : 'Ban member'
                          }
                          className="p-1.5 rounded-lg border studio-smooth cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          style={{
                            borderColor: isBanned
                              ? '#b91c1c'
                              : 'rgba(185, 28, 28, 0.45)',
                            backgroundColor: isBanned
                              ? '#b91c1c'
                              : 'rgba(185, 28, 28, 0.12)',
                            color: isBanned ? '#ffffff' : '#b91c1c',
                          }}
                        >
                          <Hammer size={13} />
                        </button>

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

                    {/* Inline Lock / Ban confirmation */}
                    {activeMod && (
                      <div
                        className="p-3 rounded-xl border space-y-2.5"
                        style={{
                          backgroundColor: 'rgba(220, 38, 38, 0.06)',
                          borderColor: 'rgba(220, 38, 38, 0.3)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                            {activeMod.kind === 'lock' ? (
                              <Lock size={13} />
                            ) : (
                              <Hammer size={13} />
                            )}
                            <span>
                              {activeMod.kind === 'lock'
                                ? `Lock @${member.handle}'s account`
                                : `Ban @${member.handle}`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setModAction(null)}
                            className="p-1 rounded hover:opacity-70 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={modReason}
                          onChange={(e) => setModReason(e.target.value)}
                          maxLength={180}
                          placeholder={
                            activeMod.kind === 'lock'
                              ? 'Reason for locking (optional)...'
                              : 'Reason for banning (optional)...'
                          }
                          className="w-full px-3 py-1.5 rounded-lg border text-xs focus:outline-none"
                          style={{
                            backgroundColor: 'var(--studio-surface)',
                            borderColor: 'var(--studio-border)',
                            color: 'var(--studio-ink)',
                          }}
                        />

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setModAction(null)}
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer"
                              style={{ borderColor: 'var(--studio-border)' }}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (activeMod.kind === 'lock') {
                                  onToggleMemberLock(
                                    member.id,
                                    true,
                                    modReason.trim() || undefined
                                  );
                                } else {
                                  onToggleMemberBan(
                                    member.id,
                                    true,
                                    modReason.trim() || undefined
                                  );
                                }
                                setModAction(null);
                                setModReason('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer studio-smooth"
                            >
                              {activeMod.kind === 'lock' ? (
                                <Lock size={11} />
                              ) : (
                                <Hammer size={11} />
                              )}
                              <span>
                                {activeMod.kind === 'lock'
                                  ? 'Confirm Lock'
                                  : 'Confirm Ban'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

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
                              {has && (
                                <Check
                                  size={11}
                                  style={{ color: 'var(--studio-accent)' }}
                                />
                              )}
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
            <div className="text-xs font-semibold">
              Event, Q&amp;A &amp; Prompt 2 Controls (Turn on/off for everyone)
            </div>
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--studio-ink)' }}>
                  Event
                </span>
                <button
                  type="button"
                  data-testid="admin-toggle-event"
                  onClick={() => {
                    const next = preferences.showEvent === false ? true : false;
                    onUpdatePreferences({ showEvent: next });
                  }}
                  className="px-3 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor:
                      preferences.showEvent !== false
                        ? 'var(--studio-ink)'
                        : 'transparent',
                    color:
                      preferences.showEvent !== false
                        ? 'var(--studio-surface)'
                        : 'var(--studio-ink)',
                  }}
                >
                  {preferences.showEvent !== false ? 'Enabled for Everyone' : 'Disabled'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--studio-ink)' }}>
                  Q&amp;A (Prompt 1)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = preferences.showQAPrompt === false ? true : false;
                    onUpdatePreferences({ showQAPrompt: next, showPromptBanner: true });
                  }}
                  className="px-3 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor:
                      preferences.showQAPrompt !== false
                        ? 'var(--studio-ink)'
                        : 'transparent',
                    color:
                      preferences.showQAPrompt !== false
                        ? 'var(--studio-surface)'
                        : 'var(--studio-ink)',
                  }}
                >
                  {preferences.showQAPrompt !== false ? 'Enabled for Everyone' : 'Disabled'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--studio-ink)' }}>
                  Prompt 2 (Watch Together Live)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = preferences.showPrompt2 === false ? true : false;
                    onUpdatePreferences({ showPrompt2: next, showPromptBanner: true });
                  }}
                  className="px-3 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor:
                      preferences.showPrompt2 !== false
                        ? 'var(--studio-ink)'
                        : 'transparent',
                    color:
                      preferences.showPrompt2 !== false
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
              <span>Appears in the Explore Q&amp;A banner</span>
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

      {/* NOTIFY */}
      {section === 'notify' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSubmitNotification}
            className="p-4 rounded-xl border space-y-4"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div className="flex items-center gap-2">
              <Bell size={15} style={{ color: 'var(--studio-accent)' }} />
              <div>
                <h3 className="text-xs font-semibold">Send Notification</h3>
                <p className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                  Appears in the Notifications tab and pops up at the top center immediately.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-notify-header" className="text-xs font-semibold block">
                Header
              </label>
              <input
                id="admin-notify-header"
                type="text"
                required
                value={notifyHeader}
                onChange={(e) => setNotifyHeader(e.target.value)}
                maxLength={120}
                placeholder="e.g. Weekend Watch Party starting soon!"
                className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-ink)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-notify-body" className="text-xs font-semibold block">
                Body <span className="font-normal opacity-60">(optional)</span>
              </label>
              <textarea
                id="admin-notify-body"
                value={notifyBody}
                onChange={(e) => setNotifyBody(e.target.value)}
                rows={3}
                maxLength={400}
                placeholder="Add extra context or details..."
                className="w-full p-3 rounded-xl border text-xs leading-relaxed resize-none focus:outline-none"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-ink)',
                }}
              />
            </div>

            {/* Owner-only System vs Personal toggle */}
            {isOwner && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div>
                  <div className="text-xs font-semibold">Send as</div>
                  <div
                    className="text-[11px]"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {notifyAsSystem
                      ? 'System — no profile picture shown in the notification.'
                      : 'Personal — includes your profile picture.'}
                  </div>
                </div>
                <div
                  className="inline-flex items-center p-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setNotifyAsSystem(true)}
                    className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer studio-smooth"
                    style={{
                      backgroundColor: notifyAsSystem
                        ? 'var(--studio-ink)'
                        : 'transparent',
                      color: notifyAsSystem
                        ? 'var(--studio-surface)'
                        : 'var(--studio-ink-muted)',
                    }}
                  >
                    System
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifyAsSystem(false)}
                    className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer studio-smooth"
                    style={{
                      backgroundColor: !notifyAsSystem
                        ? 'var(--studio-ink)'
                        : 'transparent',
                      color: !notifyAsSystem
                        ? 'var(--studio-surface)'
                        : 'var(--studio-ink-muted)',
                    }}
                  >
                    Personal
                  </button>
                </div>
              </div>
            )}

            {/* Recipients */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold">Send to</div>
                {!isOwner && (
                  <span
                    className="text-[11px] inline-flex items-center gap-1 font-mono-tabular"
                    style={{
                      color: everyoneOnCooldown
                        ? '#d97706'
                        : 'var(--studio-ink-muted)',
                    }}
                  >
                    <Clock size={11} />
                    {everyoneOnCooldown
                      ? `@everyone cooldown: ${formatCooldownRemaining(everyoneCooldownRemainingMs)}`
                      : '@everyone has a 30m cooldown · individual picks have no cooldown'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={everyoneOnCooldown}
                  onClick={() => {
                    if (everyoneOnCooldown) return;
                    setNotifyEveryone(true);
                    setNotifySelectedHandles([]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer studio-smooth disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    borderColor:
                      notifyEveryone && !everyoneOnCooldown
                        ? 'var(--studio-accent)'
                        : 'var(--studio-border)',
                    backgroundColor:
                      notifyEveryone && !everyoneOnCooldown
                        ? 'var(--studio-accent)'
                        : 'var(--studio-surface-muted)',
                    color:
                      notifyEveryone && !everyoneOnCooldown
                        ? 'var(--studio-accent-ink)'
                        : 'var(--studio-ink)',
                  }}
                >
                  {notifyEveryone && !everyoneOnCooldown && <Check size={12} />}
                  <span>
                    @everyone
                    {everyoneOnCooldown
                      ? ` (${formatCooldownRemaining(everyoneCooldownRemainingMs)})`
                      : ''}
                  </span>
                </button>

                {!notifyEveryone &&
                  notifySelectedHandles.map((handle) => {
                    const m = makersByHandle.get(handle);
                    return (
                      <button
                        key={handle}
                        type="button"
                        onClick={() => handleToggleNotifyUser(handle)}
                        className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-xl border text-xs font-medium cursor-pointer studio-smooth"
                        style={{
                          borderColor: 'var(--studio-accent)',
                          backgroundColor: 'var(--studio-surface-muted)',
                        }}
                      >
                        <span>{m ? `${m.name} (@${m.handle})` : `@${handle}`}</span>
                        <X size={11} className="opacity-70" />
                      </button>
                    );
                  })}
              </div>

              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <Search size={13} style={{ color: 'var(--studio-ink-muted)' }} />
                <input
                  type="search"
                  value={notifyUserQuery}
                  onChange={(e) => setNotifyUserQuery(e.target.value)}
                  placeholder="Search users to pick specific recipients (select multiple)..."
                  aria-label="Search notification recipients"
                  className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto studio-scrollbar">
                {notifySearchMatches.map((m) => {
                  const norm = m.handle.toLowerCase();
                  const selected =
                    !notifyEveryone && notifySelectedHandles.includes(norm);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleNotifyUser(m.handle)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer studio-smooth"
                      style={{
                        borderColor: selected
                          ? 'var(--studio-accent)'
                          : 'var(--studio-border)',
                        backgroundColor: selected
                          ? 'var(--studio-surface-muted)'
                          : 'transparent',
                        color: selected
                          ? 'var(--studio-ink)'
                          : 'var(--studio-ink-muted)',
                      }}
                    >
                      <MakerAvatar maker={m} size="xs" />
                      <span>@{m.handle}</span>
                      {selected && (
                        <Check size={11} style={{ color: 'var(--studio-accent)' }} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                Target:{' '}
                <strong>
                  {notifyEveryone && !everyoneOnCooldown
                    ? '@everyone'
                    : notifySelectedHandles.length > 0
                    ? `${notifySelectedHandles.length} selected ${
                        notifySelectedHandles.length === 1 ? 'user' : 'users'
                      }`
                    : everyoneOnCooldown
                    ? 'Select user(s) required'
                    : '@everyone'}
                </strong>
              </span>
              <button
                type="submit"
                disabled={
                  !notifyHeader.trim() ||
                  (everyoneOnCooldown &&
                    (notifyEveryone || notifySelectedHandles.length === 0))
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer studio-smooth disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                {notifySentFlash ? <Check size={13} /> : <Send size={13} />}
                <span>{notifySentFlash ? 'Sent!' : 'Send notification'}</span>
              </button>
            </div>
          </form>

          {sentNotifications.length > 0 && (
            <div className="space-y-2">
              <div
                className="text-xs font-semibold"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Recent sent notifications
              </div>
              <div
                className="divide-y rounded-xl border overflow-hidden"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                {sentNotifications.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 flex items-start justify-between gap-3 text-xs"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold flex items-center gap-1.5">
                        {item.kind === 'badge' ? (
                          <Award size={12} className="text-amber-500 shrink-0" />
                        ) : (
                          <Bell size={12} style={{ color: 'var(--studio-accent)' }} className="shrink-0" />
                        )}
                        <span className="truncate">{item.header}</span>
                        {item.kind !== 'badge' && (
                          <span
                            className="text-[10px] font-medium px-1.5 py-0.5 rounded border shrink-0"
                            style={{
                              borderColor: 'var(--studio-border)',
                              color: 'var(--studio-ink-muted)',
                            }}
                          >
                            {item.asSystem ? 'System' : `@${item.actorHandle}`}
                          </span>
                        )}
                      </div>
                      {item.body && (
                        <p
                          className="text-[11px] mt-0.5 line-clamp-2"
                          style={{ color: 'var(--studio-ink-muted)' }}
                        >
                          {item.body}
                        </p>
                      )}
                    </div>
                    <div
                      className="text-[11px] font-mono-tabular shrink-0 text-right"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      <div>
                        {item.recipients === 'everyone'
                          ? '@everyone'
                          : item.recipients.map((h) => `@${h}`).join(', ')}
                      </div>
                      <div>{formatShortAgo(item.createdAtMs)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!notifyEveryone && notifySelectedHandles.length === 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-600">
              <AlertTriangle size={12} />
              <span>
                {everyoneOnCooldown
                  ? 'Select at least one user to send a notification while @everyone is on cooldown.'
                  : 'No users selected — will default back to @everyone.'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
