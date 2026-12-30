import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowUpRight,
  Bell,
  Bookmark,
  Camera,
  ExternalLink,
  Eye,
  Flame,
  FlaskConical,
  Gamepad2,
  KeyRound,
  LogIn,
  LogOut,
  Music,
  Palette,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  Volume2,
} from 'lucide-react';
import {
  getSoundConfig,
  setSoundConfig,
  playSound,
  playListenTogetherSound,
} from '../utils/soundEffects';
import { STUDIO_STICKERS } from '../data/stickers';
import { STUDIO_THEMES } from '../data/seedData';
import type {
  MakerProfile,
  ProgressPin,
  SavedBoard,
  StudioPreferences,
  ThemeId,
} from '../types/studio';
import {
  changeLivePassword,
  connectRobloxAccount,
  createListenSession,
  disconnectRobloxAccount,
  disconnectSpotify,
  endListenSession,
  fetchListenSessions,
  fetchRobloxPresence,
  fetchSpotifyNowPlaying,
  fetchSpotifyStatus,
  fetchUserStats,
  getSpotifyConnectUrl,
  uploadImageDataUrl,
  type BackendUserStats,
  type ListenSession,
  type RobloxPresenceResponse,
  type SpotifyNowPlayingResponse,
} from '../services/progressApi';
import {
  getStickerTokenId,
  normalizeRobloxPresence,
  parseSpotifyEmbed,
} from '../utils/backendAdapter';
import { getMutualFriendsHandles } from '../utils/studioLogic';
import { MakerAvatar } from './MakerAvatar';
import { PinSpecimenVisual } from './PinSpecimenVisual';
import { SpotifyGlyph, SpotifyNowPlayingCard } from './SpotifyNowPlayingCard';
import { notifyListenSessionChanged } from './SpotifyListenMiniPlayer';
import { StickerPicker } from './StickerPicker';
import {
  BADGE_DEFINITIONS,
  BadgeInventory,
  DisplayBadgeIcon,
  RichBioText,
  SpotifyEmbedCard,
  resolveUserBadges,
} from './UserBadges';
import { hasAdminAccess } from './AdminPanel';

export type ProfileMainTab = 'profile' | 'stats' | 'settings';
export type ProfileSettingsTab =
  | 'profile'
  | 'account'
  | 'notifications'
  | 'appearance'
  | 'privacy'
  | 'integrations'
  | 'beta'
  | 'admin';

interface ProfileViewProps {
  me: MakerProfile;
  myPins: ProgressPin[];
  allPins: ProgressPin[];
  makersById: Record<string, MakerProfile>;
  boards: SavedBoard[];
  preferences: StudioPreferences;
  isLiveSession?: boolean;
  isDemoMode?: boolean;
  initialTab?: ProfileMainTab;
  initialSettingsTab?: ProfileSettingsTab;
  dailyPrompt?: string | null;
  onOpenPin: (pinId: string) => void;
  onDeletePin?: (pinId: string) => void;
  onOpenComposer: () => void;
  onOpenPublicProfile: (handle: string) => void;
  onSelectAvatarSticker: (stickerUrl: string) => void;
  onSelectAvatarPhoto?: (avatarUrl: string) => Promise<void>;
  onSelectDisplayBadge?: (badgeId: string | null) => Promise<void>;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
  onUpdateProfile?: (updates: Partial<MakerProfile>) => Promise<void>;
  onUpdatePreferences?: (updates: Partial<StudioPreferences>) => void;
  onSelectTheme?: (themeId: ThemeId) => void;
  onDeleteAccount?: () => Promise<boolean>;
  onUpdateMemberRole?: (makerId: string, adminRole: string) => Promise<boolean> | void;
  onToggleMemberBadge?: (makerId: string, badgeId: string) => Promise<boolean> | void;
  onUpdateDailyPrompt?: (prompt: string | null) => void;
  canReturnToLive?: boolean;
  onEnterDemo?: () => void;
  onExitDemo?: () => void;
  onResetDemo?: () => void;
  onOpenExplore?: () => void;
  onOpenAdminPage?: () => void;
}

const TIMEZONES = [
  { value: 'America/Los_Angeles', label: 'Pacific Time - US & Canada' },
  { value: 'America/Denver', label: 'Mountain Time - US & Canada' },
  { value: 'America/Chicago', label: 'Central Time - US & Canada' },
  { value: 'America/New_York', label: 'Eastern Time - US & Canada' },
  { value: 'America/Anchorage', label: 'Alaska Time - US & Canada' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time - US & Canada' },
  { value: 'Europe/London', label: 'London' },
  { value: 'Europe/Berlin', label: 'Central Europe' },
  { value: 'Asia/Tokyo', label: 'Tokyo' },
  { value: 'Asia/Seoul', label: 'Seoul' },
  { value: 'Asia/Kolkata', label: 'India' },
  { value: 'Australia/Sydney', label: 'Sydney' },
  { value: 'UTC', label: 'UTC' },
];

function formatZonePreview(zone: string): string {
  if (!zone) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: zone,
      timeZoneName: 'short',
    }).format(new Date());
  } catch {
    return zone;
  }
}

function getNotifPref(key: string, fallback: unknown = true): unknown {
  try {
    const raw = window.localStorage.getItem('notifPrefs');
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    return key in parsed ? parsed[key] : fallback;
  } catch {
    return fallback;
  }
}

function setNotifPref(key: string, val: unknown) {
  try {
    const raw = window.localStorage.getItem('notifPrefs');
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    parsed[key] = val;
    window.localStorage.setItem('notifPrefs', JSON.stringify(parsed));
  } catch {
    // Ignore storage error
  }
}

function buildHeatmapWeeks(postsByDay: Record<string, number>) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - 364);
  start.setDate(start.getDate() - start.getDay());

  const weeks: { ds: string; count: number; month: string }[][] = [];
  const cur = new Date(start);
  while (cur <= today) {
    const week: { ds: string; count: number; month: string }[] = [];
    for (let d = 0; d < 7; d++) {
      const ds = cur.toISOString().slice(0, 10);
      week.push({
        ds,
        count: cur <= today ? postsByDay[ds] || 0 : -1,
        month: cur.getDate() === 1 ? cur.toLocaleString('en-US', { month: 'short' }) : '',
      });
      cur.setDate(cur.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

export function ProfileView({
  me,
  myPins,
  allPins,
  makersById,
  boards,
  preferences,
  isLiveSession = false,
  initialTab,
  initialSettingsTab,
  onOpenPin,
  onOpenComposer,
  onOpenPublicProfile,
  onSelectAvatarSticker,
  onSelectAvatarPhoto,
  onSelectDisplayBadge,
  onOpenAuth,
  onSignOut,
  onUpdateProfile,
  onUpdatePreferences,
  onSelectTheme,
  onDeleteAccount,
  onOpenAdminPage,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileMainTab>(initialTab ?? 'profile');
  const [activeSettingsTab, setActiveSettingsTab] = useState<ProfileSettingsTab>(
    initialSettingsTab ?? 'profile'
  );

  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [followListMode, setFollowListMode] = useState<
    'friends' | 'followers' | 'following' | null
  >(null);
  const [nameVal, setNameVal] = useState(me.name || '');
  const [bioVal, setBioVal] = useState(me.bio || '');
  const [timezoneVal, setTimezoneVal] = useState(me.timezone || 'UTC');
  const [spotifyVal, setSpotifyVal] = useState(me.spotify || '');
  const [emailVal, setEmailVal] = useState(me.email || '');
  const [emailNotifs, setEmailNotifs] = useState(me.emailNotifications !== false);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [stats, setStats] = useState<BackendUserStats | null>(null);
  const [spotifyNP, setSpotifyNP] = useState<SpotifyNowPlayingResponse | null>(null);
  const [spotifyConfigured, setSpotifyConfigured] = useState(true);
  const [myListenSession, setMyListenSession] = useState<ListenSession | null>(null);
  const [listenBusy, setListenBusy] = useState(false);
  const [robloxPresence, setRobloxPresence] = useState<RobloxPresenceResponse | null>(null);
  const [robloxBusy, setRobloxBusy] = useState(false);
  const [robloxInput, setRobloxInput] = useState(me.robloxAccount?.robloxUsername || '');

  const [notifPrefs, setNotifPrefsState] = useState<Record<string, unknown>>(() => ({
    'notif-likes': getNotifPref('notif-likes', true),
    'notif-comments': getNotifPref('notif-comments', true),
    'notif-follows': getNotifPref('notif-follows', true),
    'notif-mentions': getNotifPref('notif-mentions', true),
    'notif-reactions': getNotifPref('notif-reactions', true),
    'notif-events': getNotifPref('notif-events', true),
    'community-level': getNotifPref('community-level', 'mentions'),
    'chat-sounds': getNotifPref('chat-sounds', true),
    'chat-alerts': getNotifPref('chat-alerts', false),
    'browser-push': getNotifPref('browser-push', false),
  }));

  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const bioTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialSettingsTab) setActiveSettingsTab(initialSettingsTab);
  }, [initialSettingsTab]);

  useEffect(() => {
    setNameVal(me.name || '');
    setBioVal(me.bio || '');
    setTimezoneVal(me.timezone || 'UTC');
    setSpotifyVal(me.spotify || '');
    setEmailVal(me.email || '');
    setEmailNotifs(me.emailNotifications !== false);
    setRobloxInput(me.robloxAccount?.robloxUsername || '');
  }, [me]);

  useEffect(() => {
    if (!isLiveSession) return;
    let cancelled = false;
    fetchUserStats(me.handle).then((s) => {
      if (!cancelled && s) setStats(s);
    });
    fetchSpotifyStatus().then((st) => {
      if (!cancelled && st && st.configured === false) {
        setSpotifyConfigured(false);
      }
    });

    const refreshPresenceAndSession = async () => {
      if (!me.backendId) return;
      const [np, rb, sessions] = await Promise.all([
        fetchSpotifyNowPlaying(me.backendId).catch(() => null),
        me.robloxAccount?.connected
          ? fetchRobloxPresence(me.backendId).catch(() => null)
          : Promise.resolve(null),
        fetchListenSessions().catch(() => []),
      ]);
      if (cancelled) return;
      setSpotifyNP(np);
      setRobloxPresence(rb);
      setMyListenSession(
        sessions.find((s) => s.hostUsername === me.handle) ?? null
      );
    };

    refreshPresenceAndSession();
    const timer = window.setInterval(refreshPresenceAndSession, 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isLiveSession, me.handle, me.backendId, me.robloxAccount?.connected]);

  const normalizedRoblox = normalizeRobloxPresence(robloxPresence);

  const handleRefreshRobloxNow = async () => {
    if (!me.backendId) return;
    setRobloxBusy(true);
    const rb = await fetchRobloxPresence(me.backendId).catch(() => null);
    setRobloxBusy(false);
    setRobloxPresence(rb);
    const norm = normalizeRobloxPresence(rb);
    if (norm?.inlineLabel) {
      showToast(norm.inlineLabel);
    } else {
      showToast(
        'No live Roblox game detected right now. Check Roblox activity privacy settings or backend status.'
      );
    }
  };

  const handleRefreshSpotifyNow = async () => {
    if (!me.backendId) return;
    setListenBusy(true);
    const [np, sessions] = await Promise.all([
      fetchSpotifyNowPlaying(me.backendId).catch(() => null),
      fetchListenSessions().catch(() => []),
    ]);
    setListenBusy(false);
    setSpotifyNP(np);
    setMyListenSession(sessions.find((s) => s.hostUsername === me.handle) ?? null);
    if (!np?.playing) {
      showToast('Nothing playing on Spotify right now.');
    }
  };

  const totalLikes = myPins.reduce((acc, p) => acc + p.likes, 0);
  const followersCount = me.followersCount ?? me.followers?.length ?? 0;
  const followingCount = me.followingCount ?? me.followingHandles?.length ?? 0;
  const friendsHandles = useMemo(
    () => getMutualFriendsHandles(me, makersById),
    [me, makersById]
  );
  const isBetaTester =
    (Array.isArray(me.badges) &&
      (me.badges.includes('tester') || me.badges.includes('beta_access'))) ||
    me.adminRole === 'owner' ||
    !isLiveSession;
  const resolvedMyBadges = useMemo(() => resolveUserBadges(me), [me]);
  const isAdmin = hasAdminAccess(me, isLiveSession);

  const bookmarkedPins = useMemo(() => {
    const pinMap = Object.fromEntries(allPins.map((p) => [p.id, p]));
    const ids = new Set<string>();
    boards.forEach((b) => b.pinIds.forEach((id) => ids.add(id)));
    return Array.from(ids)
      .map((id) => pinMap[id])
      .filter((p): p is ProgressPin => Boolean(p));
  }, [boards, allPins]);

  const computedFallbackStats: BackendUserStats = useMemo(() => {
    const postsByDay: Record<string, number> = {};
    let totalWords = 0;
    let top: ProgressPin | null = null;
    myPins.forEach((p) => {
      const ds = new Date(p.timestampMs).toISOString().slice(0, 10);
      postsByDay[ds] = (postsByDay[ds] || 0) + 1;
      totalWords += `${p.title} ${p.note}`.trim().split(/\s+/).filter(Boolean).length;
      if (!top || p.likes > top.likes) top = p;
    });
    return {
      totalPosts: myPins.length,
      totalWords,
      totalLikes,
      followers: followersCount,
      longestStreak: Math.max(me.streakDays, 1),
      postsByDay,
      topPost: top
        ? {
            id: (top as ProgressPin).id,
            title: (top as ProgressPin).title,
            likes: (top as ProgressPin).likes,
          }
        : null,
    };
  }, [myPins, totalLikes, followersCount, me.streakDays]);

  const activeStats = stats ?? computedFallbackStats;
  const heatmapWeeks = useMemo(
    () => buildHeatmapWeeks(activeStats.postsByDay || {}),
    [activeStats.postsByDay]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const handleToggleNotifPref = (key: string, nextVal: unknown, label?: string) => {
    setNotifPref(key, nextVal);
    setNotifPrefsState((prev) => ({ ...prev, [key]: nextVal }));
    if (key === 'chat-sounds') {
      const enabled = Boolean(nextVal);
      setSoundConfig({ enabled });
      if (enabled) {
        playSound('send', true);
      }
    }
    if (label) {
      showToast(label);
    }
  };

  const handleSaveProfile = async () => {
    const cleanName = nameVal.trim();
    if (!cleanName) {
      showToast("Display name can't be empty.");
      return;
    }
    const cleanSpotify = spotifyVal.trim();
    if (cleanSpotify && !parseSpotifyEmbed(cleanSpotify)) {
      showToast("That doesn't look like a valid Spotify link.");
      return;
    }
    setSaving(true);
    await onUpdateProfile?.({
      name: cleanName,
      bio: bioVal.trim(),
      timezone: timezoneVal,
      spotify: cleanSpotify || null,
    });
    setSaving(false);
    showToast('Profile saved.');
  };

  const handleSaveEmail = async () => {
    const val = emailVal.trim();
    if (val && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) {
      showToast("That doesn't look like a valid email.");
      return;
    }
    setSaving(true);
    await onUpdateProfile?.({ email: val || null });
    setSaving(false);
    showToast(val ? 'Email saved.' : 'Email removed.');
  };

  const handleToggleEmailNotifs = async () => {
    if (!emailNotifs && !emailVal.trim()) {
      showToast('Add an email address first.');
      return;
    }
    const next = !emailNotifs;
    setEmailNotifs(next);
    await onUpdateProfile?.({ emailNotifications: next });
    showToast(next ? 'Email notifications on.' : 'Email notifications off.');
  };

  const handleChangePassword = async () => {
    if (!currentPass || !newPass) {
      showToast('Fill in both password fields.');
      return;
    }
    if (newPass !== confirmPass) {
      showToast("New passwords don't match.");
      return;
    }
    if (newPass === currentPass) {
      showToast('Your new password must be different from your current one.');
      return;
    }
    if (newPass.length < 8 || !/[A-Za-z]/.test(newPass) || !/[0-9]/.test(newPass)) {
      showToast('Password must be 8+ characters with at least one letter and number.');
      return;
    }
    setSaving(true);
    const res = await changeLivePassword(currentPass, newPass);
    setSaving(false);
    if (res.ok) {
      showToast('Password changed.');
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
    } else {
      showToast(res.error || 'Incorrect current password.');
    }
  };

  const handleAvatarFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('Photo must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      let finalUrl = dataUrl;
      if (isLiveSession) {
        const uploaded = await uploadImageDataUrl(dataUrl);
        if (uploaded) finalUrl = uploaded;
      }
      if (onSelectAvatarPhoto) {
        await onSelectAvatarPhoto(finalUrl);
      } else {
        await onUpdateProfile?.({ avatarImageUrl: finalUrl });
      }
      showToast('Profile photo updated.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBannerFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      showToast('Banner image must be under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      let finalUrl = dataUrl;
      if (isLiveSession) {
        const uploaded = await uploadImageDataUrl(dataUrl);
        if (uploaded) finalUrl = uploaded;
      }
      await onUpdateProfile?.({ bannerImage: finalUrl });
      showToast('Banner updated.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const insertBioToken = (stickerId: string) => {
    const token = `:${getStickerTokenId(stickerId)}:`;
    const ta = bioTextareaRef.current;
    if (!ta) {
      setBioVal((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
      return;
    }
    const start = ta.selectionStart ?? bioVal.length;
    const end = ta.selectionEnd ?? bioVal.length;
    const next = bioVal.slice(0, start) + token + bioVal.slice(end);
    setBioVal(next);
    window.requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = start + token.length;
    });
  };

  const handleEquipBadge = async (badgeId: string) => {
    const def = BADGE_DEFINITIONS[badgeId];
    if (def?.canDisplayOnName === false) {
      showToast("This badge can't be displayed on display name.");
      return;
    }
    const nextBadge = me.displayBadge === badgeId ? null : badgeId;
    if (onSelectDisplayBadge) {
      await onSelectDisplayBadge(nextBadge);
    } else {
      await onUpdateProfile?.({ displayBadge: nextBadge });
    }
    showToast(
      nextBadge
        ? `Displaying ${def?.label ?? badgeId} beside your name.`
        : `Removed ${def?.label ?? badgeId} from your name.`
    );
  };

  const handleConnectRoblox = async () => {
    if (!me.backendId) {
      showToast('Sign in to connect Roblox.');
      return;
    }
    const clean = robloxInput.trim();
    if (!clean) {
      showToast('Enter your Roblox username.');
      return;
    }
    setSaving(true);
    const res = await connectRobloxAccount(me.backendId, clean);
    setSaving(false);
    if (res.ok && res.data) {
      await onUpdateProfile?.({ robloxAccount: res.data.robloxAccount });
      const rb = await fetchRobloxPresence(me.backendId).catch(() => null);
      setRobloxPresence(rb);
      showToast(`Connected Roblox as ${res.data.robloxAccount?.robloxUsername || clean}!`);
    } else {
      showToast(res.error || 'Could not connect Roblox. Check the username.');
    }
  };

  const handleDisconnectRoblox = async () => {
    if (!me.backendId) return;
    setSaving(true);
    const res = await disconnectRobloxAccount(me.backendId);
    setSaving(false);
    if (res) {
      setRobloxPresence(null);
      await onUpdateProfile?.({ robloxAccount: { connected: false } });
      showToast('Roblox disconnected.');
    }
  };

  const handleDisconnectSpotify = async () => {
    if (!me.backendId) return;
    setSaving(true);
    const res = await disconnectSpotify(me.backendId);
    setSaving(false);
    if (res) {
      await onUpdateProfile?.({ spotifyAccount: { connected: false } });
      showToast('Spotify disconnected.');
    }
  };

  const followHandlesList =
    followListMode === 'friends'
      ? friendsHandles
      : followListMode === 'followers'
      ? me.followers || []
      : followListMode === 'following'
      ? me.followingHandles || []
      : [];

  return (
    <div className="space-y-6 max-w-5xl relative pb-20">
      <input
        ref={avatarFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAvatarFileChange}
      />
      <input
        ref={bannerFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleBannerFileChange}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-2xl border shadow-lg text-xs font-semibold animate-modal-enter"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        >
          {toastMessage}
        </div>
      )}

      {/* Account Header Card */}
      <section
        className="rounded-2xl border overflow-visible relative"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {me.bannerImage && (
          <div
            className="w-full h-36 sm:h-44 rounded-t-2xl overflow-hidden border-b"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <img src={me.bannerImage} alt="" className="w-full h-full object-cover" />
          </div>
        )}

        <div className="p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="flex items-start gap-4">
              <MakerAvatar
                maker={
                  spotifyNP?.playing?.isPlaying && spotifyNP.playing.trackName
                    ? {
                        ...me,
                        listeningActivity: {
                          trackName: spotifyNP.playing.trackName,
                          artistNames:
                            spotifyNP.playing.artistNames || spotifyNP.playing.artistName,
                          albumArt: spotifyNP.playing.albumArt,
                          trackUrl: spotifyNP.playing.trackUrl,
                          isPlaying: true,
                        },
                      }
                    : me
                }
                size="xl"
                showOnlineDot
                showOfflineDot
                framed
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1">
                  <h1 className="font-display text-2xl font-bold tracking-tight">{me.name}</h1>
                  <DisplayBadgeIcon badgeId={me.displayBadge} size={20} />
                </div>

                <div
                  className="text-xs font-mono-tabular mt-0.5 flex flex-wrap items-center gap-2"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  <span>@{me.handle} · {me.statusText}</span>
                  {me.online &&
                    preferences.showMoodStatuses !== false &&
                    me.customMood &&
                    (me.customMood.text || me.customMood.stickerUrl) && (
                    <>
                      <span>·</span>
                      <span
                        className="inline-flex items-center gap-1.5 font-sans font-medium"
                        style={{ color: 'var(--studio-ink)' }}
                      >
                        {me.customMood.stickerUrl && (
                          <img
                            src={me.customMood.stickerUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 object-contain shrink-0"
                          />
                        )}
                        <span>{me.customMood.text || 'Mood'}</span>
                      </span>
                    </>
                  )}
                  {normalizedRoblox?.inlineLabel && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                        <Gamepad2 size={11} />
                        <span>{normalizedRoblox.inlineLabel}</span>
                      </span>
                    </>
                  )}
                </div>

                {/* Friends, Follower & Following Counts */}
                <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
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
                </div>

                <p className="mt-2 text-sm max-w-xl leading-relaxed">
                  {me.bio ? (
                    <RichBioText text={me.bio} />
                  ) : (
                    <span style={{ color: 'var(--studio-ink-muted)' }}>No bio yet.</span>
                  )}
                </p>

                {/* Primary Profile Action Buttons: Switch Cat Avatar + Upload Photo + View Public Profile + Sign out */}
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAvatarPickerOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer"
                    style={{
                      borderColor: 'var(--studio-border)',
                      backgroundColor: avatarPickerOpen
                        ? 'var(--studio-surface-muted)'
                        : 'transparent',
                    }}
                  >
                    <Sparkles size={13} />
                    <span>{avatarPickerOpen ? 'Hide Avatar Picker' : 'Switch Cat Avatar'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => avatarFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <Camera size={13} />
                    <span>Upload Photo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenPublicProfile(me.handle)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <Eye size={13} />
                    <span>View Public Profile</span>
                  </button>

                  {isLiveSession && onSignOut ? (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      <LogOut size={13} />
                      <span>Sign out</span>
                    </button>
                  ) : (
                    onOpenAuth && (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
                        style={{
                          backgroundColor: 'var(--studio-accent)',
                          color: 'var(--studio-accent-ink)',
                        }}
                      >
                        <LogIn size={13} />
                        <span>Sign in to progressing.online</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Quick Numbers Summary */}
            <div className="flex flex-wrap items-center gap-5 shrink-0 font-mono-tabular">
              <div>
                <div className="text-xl font-bold">{friendsHandles.length}</div>
                <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Friends
                </div>
              </div>
              <div>
                <div className="text-xl font-bold">{followersCount}</div>
                <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Followers
                </div>
              </div>
              <div>
                <div className="text-xl font-bold">{followingCount}</div>
                <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Following
                </div>
              </div>
              <div>
                <div className="text-xl font-bold">{me.streakDays}d</div>
                <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Streak
                </div>
              </div>
              <div>
                <div className="text-xl font-bold">{myPins.length}</div>
                <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Logs
                </div>
              </div>
              <div>
                <div className="text-xl font-bold">{totalLikes}</div>
                <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Likes
                </div>
              </div>
            </div>
          </div>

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

          {avatarPickerOpen && (
            <div className="max-w-md pt-2">
              <StickerPicker
                title="Choose Your Studio Cat Avatar"
                selectedUrl={me.avatarSticker}
                onClose={() => setAvatarPickerOpen(false)}
                onSelect={(sticker) => {
                  onSelectAvatarSticker(sticker.url);
                  setAvatarPickerOpen(false);
                  showToast('Cat avatar updated.');
                }}
              />
            </div>
          )}
        </div>

        {/* Profile / Stats / Settings Tabs */}
        <div className="flex border-t px-6 gap-6" style={{ borderColor: 'var(--studio-border)' }}>
          {(['profile', 'stats', 'settings'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className="py-3 text-xs font-semibold capitalize studio-smooth cursor-pointer border-b-2"
              style={{
                borderColor: activeTab === tab ? 'var(--studio-accent)' : 'transparent',
                color: activeTab === tab ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
              }}
            >
              {tab}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: PROFILE OVERVIEW */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Badges Inventory */}
            <section
              className="rounded-2xl border p-5 space-y-3"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold">Badges</h2>
                <span className="text-xs font-mono-tabular" style={{ color: 'var(--studio-ink-muted)' }}>
                  Click a badge to feature it beside your name
                </span>
              </div>
              <BadgeInventory
                badges={resolvedMyBadges}
                activeDisplayBadge={me.displayBadge}
                interactive
                onSelectDisplayBadge={handleEquipBadge}
              />
            </section>

            {/* Build Logs */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">
                  Your Build Logs ({myPins.length})
                </h2>
                <button
                  type="button"
                  onClick={onOpenComposer}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  + Log Progress
                </button>
              </div>

              {myPins.length === 0 ? (
                <div
                  className="rounded-2xl border p-8 text-center text-sm"
                  style={{
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink-muted)',
                  }}
                >
                  No entries published yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {myPins.map((pin) => (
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
                        <h3 className="font-display text-sm font-semibold line-clamp-1">
                          {pin.title}
                        </h3>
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

          {/* Sidebar Column: Details, Spotify, Bookmarks */}
          <div className="space-y-6">
            {spotifyNP?.playing ? (
              <SpotifyNowPlayingCard
                track={spotifyNP.playing}
                sessionAction={
                  me.backendId
                    ? {
                        isActiveHost: Boolean(myListenSession),
                        busy: listenBusy,
                        onStartSession: async () => {
                          if (!me.backendId) return;
                          setListenBusy(true);
                          const created = await createListenSession(me.backendId);
                          setListenBusy(false);
                          if (created) {
                            setMyListenSession(created);
                            playListenTogetherSound();
                            showToast('Listen Together session started!');
                            notifyListenSessionChanged();
                          } else {
                            showToast('Could not start Listen Together session.');
                          }
                        },
                        onEndSession: async () => {
                          if (!me.backendId || !myListenSession) return;
                          setListenBusy(true);
                          await endListenSession(myListenSession.id, me.backendId);
                          setListenBusy(false);
                          setMyListenSession(null);
                          showToast('Ended Listen Together session.');
                          notifyListenSessionChanged();
                        },
                      }
                    : undefined
                }
              />
            ) : (
              <section
                className="rounded-2xl border p-4 space-y-2.5"
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular font-semibold text-emerald-500">
                    <SpotifyGlyph size={13} />
                    <span>Currently Listening To</span>
                  </div>
                  {me.spotifyAccount?.connected && me.backendId && (
                    <button
                      type="button"
                      disabled={listenBusy}
                      onClick={handleRefreshSpotifyNow}
                      aria-label="Refresh Spotify now playing"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold cursor-pointer studio-smooth disabled:opacity-50"
                      style={{
                        borderColor: 'var(--studio-border)',
                        backgroundColor: 'var(--studio-surface-muted)',
                      }}
                    >
                      <RefreshCw size={10} />
                      <span>Refresh</span>
                    </button>
                  )}
                </div>

                {me.spotifyAccount?.connected ? (
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
                    Nothing playing on Spotify right now. Play a song on Spotify (with Private Session off) and it will show up here automatically.
                  </p>
                ) : isLiveSession && me.backendId ? (
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
                      Connect Spotify to show your live track here and in DMs.
                    </p>
                    <a
                      href={getSpotifyConnectUrl(me.backendId)}
                      target={
                        typeof window !== 'undefined' && window.self !== window.top
                          ? '_blank'
                          : undefined
                      }
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 inline-flex items-center"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-ink)',
                      }}
                    >
                      Connect
                    </a>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
                      Sign in and connect Spotify in Settings → Integrations to display your live track.
                    </p>
                    {onOpenAuth && (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--studio-accent)',
                          color: 'var(--studio-accent-ink)',
                        }}
                      >
                        Sign in
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Live Roblox Activity Card on own profile */}
            {me.robloxAccount?.connected && (
              normalizedRoblox &&
              (normalizedRoblox.state === 'in_game' || normalizedRoblox.state === 'in_studio') ? (
                <a
                  href={normalizedRoblox.gameUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-2xl border p-4 flex items-center gap-3 studio-smooth hover:-translate-y-0.5"
                  style={{
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  {normalizedRoblox.gameIconUrl ? (
                    <img
                      src={normalizedRoblox.gameIconUrl}
                      alt={normalizedRoblox.gameName || 'Roblox'}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-rose-500/10 text-rose-500 shrink-0">
                      <Gamepad2 size={20} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-rose-500 font-semibold">
                      {normalizedRoblox.state === 'in_studio'
                        ? 'In Roblox Studio'
                        : 'Playing on Roblox'}
                    </div>
                    <div className="text-xs font-semibold truncate">
                      {normalizedRoblox.gameName || 'Roblox'}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      {normalizedRoblox.robloxUsername || me.robloxAccount.robloxUsername}
                    </div>
                  </div>
                </a>
              ) : (
                <section
                  className="rounded-2xl border p-4 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular font-semibold text-rose-500">
                      <Gamepad2 size={13} />
                      <span>
                        {normalizedRoblox?.state === 'online'
                          ? 'Online on Roblox'
                          : 'Roblox Activity'}
                      </span>
                    </div>
                    {me.backendId && (
                      <button
                        type="button"
                        disabled={robloxBusy}
                        onClick={handleRefreshRobloxNow}
                        aria-label="Refresh Roblox activity"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold cursor-pointer studio-smooth disabled:opacity-50"
                        style={{
                          borderColor: 'var(--studio-border)',
                          backgroundColor: 'var(--studio-surface-muted)',
                        }}
                      >
                        <RefreshCw size={10} />
                        <span>Refresh</span>
                      </button>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
                    {normalizedRoblox?.state === 'online'
                      ? `Online on Roblox as ${normalizedRoblox.robloxUsername || me.robloxAccount.robloxUsername}. Launch a game to show it here.`
                      : `Connected as ${me.robloxAccount.robloxUsername}. No live game is being reported right now—make sure your Roblox activity visibility is enabled and the backend has Roblox presence authentication configured.`}
                  </p>
                </section>
              )
            )}

            <section
              className="rounded-2xl border p-5 space-y-3"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <h2 className="font-display text-sm font-semibold">Details</h2>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--studio-ink-muted)' }}>Joined</span>
                  <span className="font-mono-tabular">
                    {me.joined
                      ? new Date(me.joined).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : 'Member'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--studio-ink-muted)' }}>Streak</span>
                  <span className="font-mono-tabular inline-flex items-center gap-1 font-semibold">
                    <Flame size={12} className="text-amber-500" />
                    {me.streakDays} {me.streakDays === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--studio-ink-muted)' }}>Timezone</span>
                  <span className="font-mono-tabular truncate max-w-[160px]">
                    {me.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}
                  </span>
                </div>
              </div>
            </section>

            {me.spotify && (
              <section
                className="rounded-2xl border p-5 space-y-3"
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <h2 className="font-display text-sm font-semibold">Featured Track</h2>
                <SpotifyEmbedCard spotifyUrl={me.spotify} />
              </section>
            )}

            <section
              className="rounded-2xl border p-5 space-y-3"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold inline-flex items-center gap-1.5">
                  <Bookmark size={14} />
                  <span>Bookmarks ({bookmarkedPins.length})</span>
                </h2>
              </div>
              {bookmarkedPins.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  Nothing saved yet — bookmark posts to find them here.
                </p>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--studio-border)' }}>
                  {bookmarkedPins.slice(0, 6).map((pin) => (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => onOpenPin(pin.id)}
                      className="w-full py-2.5 text-left hover:opacity-80 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-medium truncate">{pin.title}</span>
                      <span
                        className="text-[11px] font-mono-tabular shrink-0"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        @{pin.authorId}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: STATS & 1-YEAR HEATMAP */}
      {activeTab === 'stats' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              className="p-5 rounded-2xl border"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span className="block text-2xl font-bold font-mono-tabular">
                {activeStats.totalPosts}
              </span>
              <span
                className="text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Posts Published
              </span>
            </div>
            <div
              className="p-5 rounded-2xl border"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span className="block text-2xl font-bold font-mono-tabular">
                {activeStats.totalWords >= 1000
                  ? `${(activeStats.totalWords / 1000).toFixed(1).replace(/\.0$/, '')}k`
                  : activeStats.totalWords}
              </span>
              <span
                className="text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Words Written
              </span>
            </div>
            <div
              className="p-5 rounded-2xl border"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span className="block text-2xl font-bold font-mono-tabular">
                {activeStats.totalLikes}
              </span>
              <span
                className="text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Likes Received
              </span>
            </div>
            <div
              className="p-5 rounded-2xl border"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span className="block text-2xl font-bold font-mono-tabular">
                {activeStats.followers}
              </span>
              <span
                className="text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Followers
              </span>
            </div>
          </div>

          <div
            className="rounded-2xl border p-5 flex items-center justify-around text-center"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div>
              <div className="text-2xl font-bold font-mono-tabular">{me.streakDays}</div>
              <div
                className="text-[11px] uppercase tracking-wider mt-1"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Current Streak
              </div>
            </div>
            <div className="h-10 w-px" style={{ backgroundColor: 'var(--studio-border)' }} />
            <div>
              <div className="text-2xl font-bold font-mono-tabular">
                {activeStats.longestStreak}
              </div>
              <div
                className="text-[11px] uppercase tracking-wider mt-1"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Longest Streak
              </div>
            </div>
          </div>

          <section
            className="rounded-2xl border p-5 space-y-3"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-display text-sm font-semibold">Writing days — last year</span>
              <span className="font-mono-tabular" style={{ color: 'var(--studio-ink-muted)' }}>
                365 days
              </span>
            </div>
            <div className="overflow-x-auto pb-1">
              <div className="inline-flex flex-col gap-1">
                <div className="flex gap-1">
                  {heatmapWeeks.map((week, wIdx) => {
                    const monthLabel = week.find((d) => d.month)?.month || '';
                    return (
                      <div
                        key={`m-${wIdx}`}
                        className="w-[11px] text-[9px] whitespace-nowrap overflow-visible font-mono-tabular"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        {monthLabel}
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-1">
                  {heatmapWeeks.map((week, wIdx) => (
                    <div key={`w-${wIdx}`} className="flex flex-col gap-1">
                      {week.map((day) =>
                        day.count < 0 ? (
                          <div key={day.ds} className="w-[11px] h-[11px]" />
                        ) : (
                          <div
                            key={day.ds}
                            title={`${day.ds}${day.count ? ` · ${day.count} post${day.count > 1 ? 's' : ''}` : ''}`}
                            className="w-[11px] h-[11px] rounded-[2px]"
                            style={{
                              backgroundColor:
                                day.count <= 0
                                  ? 'var(--studio-surface-muted)'
                                  : 'var(--studio-accent)',
                              opacity:
                                day.count <= 0
                                  ? 0.85
                                  : day.count === 1
                                  ? 0.45
                                  : day.count === 2
                                  ? 0.72
                                  : 1,
                            }}
                          />
                        )
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {activeStats.topPost && (
            <section
              className="rounded-2xl border p-5 space-y-2"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <h3 className="font-display text-sm font-semibold">Best post</h3>
              <button
                type="button"
                onClick={() => onOpenPin(activeStats.topPost!.id)}
                className="w-full text-left p-4 rounded-xl border cursor-pointer studio-smooth hover:opacity-90"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="text-sm font-semibold">
                  {activeStats.topPost.title || 'Untitled'}
                </div>
                <div className="text-xs font-mono-tabular mt-1" style={{ color: 'var(--studio-ink-muted)' }}>
                  {activeStats.topPost.likes} {activeStats.topPost.likes === 1 ? 'like' : 'likes'}
                </div>
              </button>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <nav className="space-y-1">
            {[
              { id: 'profile', label: 'Profile', icon: User },
              { id: 'account', label: 'Account', icon: KeyRound },
              { id: 'notifications', label: 'Notifications', icon: Bell },
              { id: 'appearance', label: 'Appearance', icon: Palette },
              { id: 'privacy', label: 'Privacy', icon: Shield },
              { id: 'integrations', label: 'Integrations', icon: ExternalLink },
              { id: 'beta', label: 'Beta', icon: FlaskConical },
              ...(isAdmin
                ? [{ id: 'admin' as const, label: 'Admin Panel', icon: ShieldCheck }]
                : []),
            ].map((sub) => {
              const Icon = sub.icon;
              const active = activeSettingsTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    if (sub.id === 'admin' && onOpenAdminPage) {
                      onOpenAdminPage();
                    } else {
                      setActiveSettingsTab(sub.id as typeof activeSettingsTab);
                    }
                  }}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold studio-smooth cursor-pointer text-left"
                  style={{
                    backgroundColor: active ? 'var(--studio-surface-muted)' : 'transparent',
                    color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon size={15} />
                    <span>{sub.label}</span>
                  </div>
                  {sub.id === 'admin' && (
                    <ArrowUpRight size={13} className="opacity-60 shrink-0" />
                  )}
                </button>
              );
            })}
          </nav>

          <div
            className="md:col-span-3 rounded-2xl border p-6 space-y-6"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            {/* SETTINGS: PROFILE */}
            {activeSettingsTab === 'profile' && (
              <div className="space-y-5">
                <h2 className="font-display text-lg font-semibold">Profile</h2>

                {isBetaTester && (
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Profile Banner (Beta)</span>
                    </div>
                    {me.bannerImage ? (
                      <img
                        src={me.bannerImage}
                        alt="Profile banner preview"
                        className="w-full h-32 object-cover rounded-xl border"
                        style={{ borderColor: 'var(--studio-border)' }}
                      />
                    ) : (
                      <div
                        className="w-full h-24 rounded-xl border border-dashed flex items-center justify-center text-xs"
                        style={{
                          borderColor: 'var(--studio-border)',
                          color: 'var(--studio-ink-muted)',
                        }}
                      >
                        No banner set
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => bannerFileRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                        style={{
                          borderColor: 'var(--studio-border)',
                          backgroundColor: 'var(--studio-surface)',
                        }}
                      >
                        Upload banner
                      </button>
                      {me.bannerImage && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateProfile?.({ bannerImage: null });
                            showToast('Banner removed.');
                          }}
                          className="px-3 py-1.5 rounded-xl border text-xs font-semibold text-rose-500 cursor-pointer"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Display Name</label>
                    <input
                      type="text"
                      value={nameVal}
                      onChange={(e) => setNameVal(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-ink)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Username</label>
                    <input
                      type="text"
                      value={`@${me.handle}`}
                      disabled
                      className="w-full px-3 py-2 rounded-xl border text-sm opacity-60 cursor-not-allowed"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-ink)',
                      }}
                    />
                    <p className="text-[11px] mt-1" style={{ color: 'var(--studio-ink-muted)' }}>
                      Username can&apos;t be changed.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Bio</label>
                    <textarea
                      ref={bioTextareaRef}
                      rows={4}
                      value={bioVal}
                      onChange={(e) => setBioVal(e.target.value)}
                      placeholder="Tell people about yourself…"
                      className="w-full px-3 py-2 rounded-xl border text-sm outline-none resize-none"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-ink)',
                      }}
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 rounded-xl border" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-surface-muted)' }}>
                      {STUDIO_STICKERS.slice(0, 20).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => insertBioToken(st.id)}
                          title={`:${getStickerTokenId(st.id)}:`}
                          className="p-1 rounded-lg hover:scale-110 studio-smooth cursor-pointer"
                        >
                          <img src={st.url} alt={st.label} className="w-6 h-6 object-contain" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Timezone</label>
                    <select
                      value={timezoneVal}
                      onChange={(e) => setTimezoneVal(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-ink)',
                      }}
                    >
                      {TIMEZONES.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] mt-1 font-mono-tabular" style={{ color: 'var(--studio-ink-muted)' }}>
                      Current time: {formatZonePreview(timezoneVal)}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Featured Spotify Link</label>
                    <input
                      type="text"
                      placeholder="https://open.spotify.com/track/..."
                      value={spotifyVal}
                      onChange={(e) => setSpotifyVal(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-ink)',
                      }}
                    />
                    <p className="text-[11px] mt-1" style={{ color: 'var(--studio-ink-muted)' }}>
                      Right-click a song in Spotify → Share → Copy Link.
                    </p>
                    {spotifyVal.trim() && (
                      <div className="mt-2">
                        {parseSpotifyEmbed(spotifyVal) ? (
                          <SpotifyEmbedCard spotifyUrl={spotifyVal} />
                        ) : (
                          <p className="text-xs text-rose-500">
                            That doesn&apos;t look like a Spotify link yet.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      color: 'var(--studio-accent-ink)',
                    }}
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </div>
            )}

            {/* SETTINGS: ACCOUNT */}
            {activeSettingsTab === 'account' && (
              <div className="space-y-6">
                <h2 className="font-display text-lg font-semibold">Account & Security</h2>

                <div className="space-y-3 pb-6 border-b" style={{ borderColor: 'var(--studio-border)' }}>
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    Email Address
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      placeholder="your@email.com"
                      value={emailVal}
                      onChange={(e) => setEmailVal(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-ink)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleSaveEmail}
                      disabled={saving}
                      className="px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-ink)',
                      }}
                    >
                      Save
                    </button>
                  </div>
                  <label className="flex items-center justify-between pt-2 cursor-pointer">
                    <span className="text-xs">
                      Email notifications
                      {!emailVal.trim() && (
                        <span className="block text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                          Add an email address first.
                        </span>
                      )}
                    </span>
                    <input
                      type="checkbox"
                      checked={emailNotifs}
                      onChange={handleToggleEmailNotifs}
                      className="w-4 h-4 rounded"
                    />
                  </label>
                </div>

                <div className="space-y-3 pb-6 border-b" style={{ borderColor: 'var(--studio-border)' }}>
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    Change Password
                  </h3>
                  <input
                    type="password"
                    placeholder="Current password"
                    value={currentPass}
                    onChange={(e) => setCurrentPass(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                      color: 'var(--studio-ink)',
                    }}
                  />
                  <input
                    type="password"
                    placeholder="New password (8+ chars, letters & numbers)"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                      color: 'var(--studio-ink)',
                    }}
                  />
                  <input
                    type="password"
                    placeholder="Confirm new password"
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                      color: 'var(--studio-ink)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleChangePassword}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border studio-smooth cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    Update Password
                  </button>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-500">
                    Danger Zone
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                    Permanently delete your account and all your posts. This cannot be undone.
                  </p>
                  {!deleteModalOpen ? (
                    <button
                      type="button"
                      onClick={() => setDeleteModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 text-rose-500 border border-rose-500/30 studio-smooth cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Delete Account</span>
                    </button>
                  ) : (
                    <div
                      className="p-4 rounded-xl border space-y-3"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <p className="text-xs font-semibold">
                        Type <span className="font-mono-tabular text-rose-500">delete</span> to confirm:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          placeholder="delete"
                          className="flex-1 px-3 py-1.5 rounded-xl border text-xs outline-none"
                          style={{
                            backgroundColor: 'var(--studio-surface)',
                            borderColor: 'var(--studio-border)',
                            color: 'var(--studio-ink)',
                          }}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (deleteConfirmText.trim().toLowerCase() !== 'delete') {
                              showToast("Type 'delete' to confirm.");
                              return;
                            }
                            if (onDeleteAccount) {
                              const ok = await onDeleteAccount();
                              if (!ok) showToast('Could not delete account.');
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 text-white cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteModalOpen(false);
                            setDeleteConfirmText('');
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs border cursor-pointer"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SETTINGS: NOTIFICATIONS */}
            {activeSettingsTab === 'notifications' && (
              <div className="space-y-5">
                <h2 className="font-display text-lg font-semibold">Notifications</h2>

                <div className="space-y-2">
                  {[
                    {
                      key: 'browser-push',
                      title: 'Browser push notifications',
                      note: 'Get a popup for likes, replies, follows, and messages.',
                    },
                    {
                      key: 'chat-sounds',
                      title: 'Chat sounds',
                      note: 'Play a subtle chime when new messages arrive.',
                    },
                    {
                      key: 'chat-alerts',
                      title: 'Chat alerts',
                      note: 'Browser alerts for direct messages and mentions.',
                    },
                    {
                      key: 'notif-likes',
                      title: 'Likes',
                      note: 'When someone likes your build log.',
                    },
                    {
                      key: 'notif-comments',
                      title: 'Comments',
                      note: 'When someone replies to your entry.',
                    },
                    {
                      key: 'notif-follows',
                      title: 'Follows',
                      note: 'When someone follows you.',
                    },
                    {
                      key: 'notif-mentions',
                      title: 'Community mentions',
                      note: '@mentions in community chat.',
                    },
                    {
                      key: 'notif-reactions',
                      title: 'Reactions',
                      note: 'When someone reacts to your message.',
                    },
                    {
                      key: 'notif-events',
                      title: 'Event alerts',
                      note: 'Score saves and leaderboard news.',
                    },
                  ].map((item) => {
                    const isSounds = item.key === 'chat-sounds';
                    const isChecked = Boolean(notifPrefs[item.key]);
                    return (
                      <div
                        key={item.key}
                        className="rounded-xl border transition-colors"
                        style={{
                          backgroundColor: 'var(--studio-surface-muted)',
                          borderColor: 'var(--studio-border)',
                        }}
                      >
                        <label className="flex items-center justify-between p-3 cursor-pointer">
                          <div>
                            <span className="block text-xs font-semibold">{item.title}</span>
                            <span className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                              {item.note}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={async (e) => {
                              const on = e.target.checked;
                              if ((item.key === 'browser-push' || item.key === 'chat-alerts') && on) {
                                if ('Notification' in window) {
                                  const perm = await Notification.requestPermission();
                                  if (perm !== 'granted') {
                                    showToast('Allow notifications in browser settings first.');
                                    return;
                                  }
                                }
                              }
                              handleToggleNotifPref(
                                item.key,
                                on,
                                on ? `${item.title} enabled.` : `${item.title} muted.`
                              );
                            }}
                            className="w-4 h-4 rounded cursor-pointer"
                          />
                        </label>

                        {isSounds && isChecked && (
                          <div
                            className="px-3 pb-3 pt-1 border-t space-y-2.5"
                            style={{ borderColor: 'var(--studio-border)' }}
                          >
                            <div className="flex items-center justify-between text-xs pt-1">
                              <span style={{ color: 'var(--studio-ink-muted)' }}>Sound Volume</span>
                              <span className="font-mono-tabular font-medium">
                                {Math.round(getSoundConfig().volume * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min="0"
                              max="1"
                              step="0.05"
                              value={getSoundConfig().volume}
                              onChange={(e) => {
                                setSoundConfig({ volume: parseFloat(e.target.value) });
                                setNotifPrefsState((prev) => ({ ...prev }));
                              }}
                              className="w-full accent-current h-1.5 rounded-lg cursor-pointer"
                              style={{ color: 'var(--studio-accent)' }}
                            />
                            <div className="text-[11px] font-medium" style={{ color: 'var(--studio-ink-muted)' }}>
                              Test Sound Cues:
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {[
                                { id: 'send' as const, label: 'Send' },
                                { id: 'receive' as const, label: 'Receive' },
                                { id: 'dm' as const, label: 'Direct Msg' },
                                { id: 'reaction' as const, label: 'Reaction' },
                                { id: 'listen_together' as const, label: 'Music Sync' },
                                { id: 'notification' as const, label: 'Alert' },
                              ].map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    playSound(s.id, true);
                                  }}
                                  className="px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 hover:opacity-80 cursor-pointer studio-smooth"
                                  style={{
                                    borderColor: 'var(--studio-border)',
                                    backgroundColor: 'var(--studio-surface)',
                                  }}
                                >
                                  <Volume2 size={11} className="opacity-70" />
                                  <span>{s.label}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--studio-ink-muted)' }}>
                    Community Message Level
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all', label: 'All messages' },
                      { id: 'mentions', label: '@mentions only' },
                      { id: 'off', label: 'Off' },
                    ].map((opt) => {
                      const active = (notifPrefs['community-level'] || 'mentions') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            handleToggleNotifPref(
                              'community-level',
                              opt.id,
                              `Community alerts: ${opt.label}`
                            )
                          }
                          className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer studio-smooth"
                          style={{
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                            backgroundColor: active
                              ? 'var(--studio-surface-muted)'
                              : 'transparent',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SETTINGS: APPEARANCE */}
            {activeSettingsTab === 'appearance' && (
              <div className="space-y-5">
                <h2 className="font-display text-lg font-semibold">Appearance</h2>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--studio-ink-muted)' }}>
                    Studio Theme
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {STUDIO_THEMES.map((t) => {
                      const active = preferences.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onSelectTheme?.(t.id);
                            showToast(`Theme: ${t.name}`);
                          }}
                          className="p-3 rounded-xl border flex items-center justify-between cursor-pointer studio-smooth"
                          style={{
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                            backgroundColor: active
                              ? 'var(--studio-surface-muted)'
                              : 'transparent',
                          }}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-5 h-5 rounded-full border"
                              style={{
                                backgroundColor: t.swatchBg,
                                borderColor: 'var(--studio-border)',
                              }}
                            />
                            <span className="text-xs font-semibold">{t.name}</span>
                          </div>
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: t.swatchAccent }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    className="flex items-center justify-between p-3 rounded-xl border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <div>
                      <span className="block text-xs font-semibold">Show Daily Prompt Banner</span>
                      <span className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                        Display the daily prompt card above your Explore masonry grid.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.showPromptBanner}
                      onChange={(e) =>
                        onUpdatePreferences?.({ showPromptBanner: e.target.checked })
                      }
                      className="w-4 h-4 rounded"
                    />
                  </label>

                  <label
                    className="flex items-center justify-between p-3 rounded-xl border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <div>
                      <span className="block text-xs font-semibold">Show Card Captions</span>
                      <span className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                        Display note excerpts underneath titles in the feed.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.showCardCaptions}
                      onChange={(e) =>
                        onUpdatePreferences?.({ showCardCaptions: e.target.checked })
                      }
                      className="w-4 h-4 rounded"
                    />
                  </label>

                  <label
                    className="flex items-center justify-between p-3 rounded-xl border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <div>
                      <span className="block text-xs font-semibold">Show Status &amp; Moods</span>
                      <span className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                        Show custom mood statuses and DM notes only. Watch Together, Spotify, and Roblox stay visible.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.showMoodStatuses !== false}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        onUpdatePreferences?.({ showMoodStatuses: enabled });
                        showToast(
                          enabled
                            ? 'Status & moods enabled.'
                            : 'Status & moods hidden (activities stay visible).'
                        );
                      }}
                      className="w-4 h-4 rounded cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* SETTINGS: PRIVACY */}
            {activeSettingsTab === 'privacy' && (
              <div className="space-y-5">
                <h2 className="font-display text-lg font-semibold">Privacy</h2>
                <div className="space-y-2.5 opacity-70">
                  {[
                    ['Ghost mode', 'Appear offline while still browsing'],
                    ['Open DMs', 'Let anyone message you, not just followers'],
                    ['Profile visibility', 'Control who can see your profile'],
                  ].map(([title, note]) => (
                    <div
                      key={title}
                      className="p-3 rounded-xl border flex items-center justify-between"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <div>
                        <span className="block text-xs font-semibold">{title}</span>
                        <span className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                          {note}
                        </span>
                      </div>
                      <span
                        className="text-[10px] font-mono-tabular uppercase tracking-wider px-2 py-0.5 rounded border"
                        style={{ borderColor: 'var(--studio-border)' }}
                      >
                        Soon
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SETTINGS: INTEGRATIONS */}
            {activeSettingsTab === 'integrations' && (
              <div className="space-y-5">
                <h2 className="font-display text-lg font-semibold">Integrations</h2>

                {/* Spotify */}
                <div
                  className="p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                      <Music size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">Spotify</div>
                      <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                        {me.spotifyAccount?.connected
                          ? me.spotifyAccount.displayName
                            ? `Connected as ${me.spotifyAccount.displayName}`
                            : 'Connected — profile info missing (try reconnecting if tracks do not show)'
                          : 'Shows what you are listening to on your profile and in chat.'}
                      </div>
                    </div>
                  </div>
                  {me.spotifyAccount?.connected ? (
                    <div className="flex items-center gap-2 shrink-0">
                      {!me.spotifyAccount.displayName && me.backendId && spotifyConfigured && (
                        <a
                          href={getSpotifyConnectUrl(me.backendId)}
                          target={
                            typeof window !== 'undefined' && window.self !== window.top
                              ? '_blank'
                              : undefined
                          }
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer inline-flex items-center"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          Reconnect
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={handleDisconnectSpotify}
                        disabled={saving}
                        className="px-3.5 py-1.5 rounded-xl border text-xs font-semibold text-rose-500 cursor-pointer shrink-0"
                        style={{ borderColor: 'var(--studio-border)' }}
                      >
                        Disconnect
                      </button>
                    </div>
                  ) : !spotifyConfigured || !me.backendId ? (
                    <button
                      type="button"
                      disabled
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 opacity-50"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-ink)',
                      }}
                    >
                      {!spotifyConfigured ? 'Not configured' : 'Sign in first'}
                    </button>
                  ) : (
                    <a
                      href={getSpotifyConnectUrl(me.backendId)}
                      target={
                        typeof window !== 'undefined' && window.self !== window.top
                          ? '_blank'
                          : undefined
                      }
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 inline-flex items-center"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-ink)',
                      }}
                    >
                      Connect Spotify
                    </a>
                  )}
                </div>

                {spotifyNP?.playing && (
                  <SpotifyNowPlayingCard track={spotifyNP.playing} compact />
                )}

                {/* Roblox */}
                <div
                  className="p-4 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                      <Gamepad2 size={18} />
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-semibold">Roblox</div>
                      <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                        {me.robloxAccount?.connected
                          ? `Connected as ${me.robloxAccount.robloxUsername}`
                          : 'Shows what Roblox game you are playing on your profile.'}
                      </div>
                    </div>
                  </div>

                  {me.robloxAccount?.connected ? (
                    <div className="space-y-2.5">
                      <div
                        className="text-xs leading-relaxed"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        {normalizedRoblox?.inlineLabel
                          ? `Status: ${normalizedRoblox.inlineLabel}`
                          : 'No live game reported right now. Ensure your Roblox joins/activity are visible and that the backend server has Roblox presence authentication configured.'}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleRefreshRobloxNow}
                          disabled={robloxBusy || !me.backendId}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-50"
                          style={{
                            borderColor: 'var(--studio-border)',
                            backgroundColor: 'var(--studio-surface)',
                          }}
                        >
                          <RefreshCw size={12} />
                          <span>Refresh</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDisconnectRoblox}
                          disabled={saving}
                          className="px-3.5 py-1.5 rounded-xl border text-xs font-semibold text-rose-500 cursor-pointer"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          Disconnect Roblox
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Your Roblox username"
                        value={robloxInput}
                        onChange={(e) => setRobloxInput(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-xl border text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--studio-surface)',
                          borderColor: 'var(--studio-border)',
                          color: 'var(--studio-ink)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleConnectRoblox}
                        disabled={saving || !me.backendId}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: 'var(--studio-accent)',
                          color: 'var(--studio-accent-ink)',
                        }}
                      >
                        Connect
                      </button>
                    </div>
                  )}
                </div>

                {/* Steam (Coming Soon) */}
                <div
                  className="p-4 rounded-xl border flex items-center justify-between opacity-60"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                      <Gamepad2 size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">Steam</div>
                      <div className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                        Shows what game you are playing on your profile.
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-[10px] font-mono-tabular uppercase tracking-wider px-2 py-0.5 rounded border"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    Coming Soon
                  </span>
                </div>
              </div>
            )}

            {/* SETTINGS: BETA */}
            {activeSettingsTab === 'beta' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-semibold">Beta Preview</h2>
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                    style={{
                      background: 'linear-gradient(135deg, #a78bfa, #60a5fa)',
                      color: '#ffffff',
                    }}
                  >
                    <FlaskConical size={11} />
                    <span>Beta</span>
                  </span>
                </div>
                <div
                  className="p-4 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'rgba(168, 85, 247, 0.15)',
                        color: '#A855F7',
                      }}
                    >
                      <FlaskConical size={18} />
                    </div>
                    <div>
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        <span>
                          {isBetaTester
                            ? 'Early tester & Beta access enabled'
                            : 'Beta access is invite-only'}
                        </span>
                        <DisplayBadgeIcon badgeId="beta_access" size={14} />
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                        {isBetaTester
                          ? 'You have access to profile cover banners, experimental Studio views, and the Beta Access badge.'
                          : 'You need the Beta Access or Early Tester badge to unlock experimental beta features.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SETTINGS: ADMIN PANEL */}
            {activeSettingsTab === 'admin' && (
              <div
                className="p-6 rounded-2xl border space-y-5"
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="p-3 rounded-2xl border"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-accent)',
                      }}
                    >
                      <ShieldCheck size={24} />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold">Studio Administration</h2>
                      <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                        Manage daily prompts, review members, assign roles, and moderate pins.
                      </p>
                    </div>
                  </div>
                  <span
                    className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                      color: 'var(--studio-accent)',
                    }}
                  >
                    {me.adminRole || (isLiveSession ? 'Admin' : 'Owner (Demo)')}
                  </span>
                </div>

                <div
                  className="p-4 rounded-xl border text-xs space-y-2 leading-relaxed"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="font-semibold text-sm">Full-Page Admin Portal</div>
                  <p style={{ color: 'var(--studio-ink-muted)' }}>
                    The Admin Panel now operates as a dedicated full-page workspace for maximum screen real estate, comprehensive tables, and focused control. It remains accessible exclusively through this Settings page.
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenAdminPage) {
                        onOpenAdminPage();
                      }
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer studio-smooth shadow-sm hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      color: 'var(--studio-accent-ink, #FFFFFF)',
                    }}
                  >
                    <span>Launch Admin Panel Page</span>
                    <ArrowUpRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
