import {
  Bell,
  Bookmark,
  Compass,
  Hash,
  HeadphoneOff,
  Headphones,
  LogIn,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Plus,
  Signal,
  SlidersHorizontal,
  SmilePlus,
  Tv,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { ActiveCallState, MakerProfile, StudioView } from '../types/studio';
import { formatCallDuration } from '../utils/callProtocol';
import { MakerAvatar } from './MakerAvatar';
import { NewYearSidebarCard } from './NewYearEventBanner';
import { ProgressLogo } from './ProgressLogo';
import { DisplayBadgeIcon } from './UserBadges';

interface LeftSidebarProps {
  activeView: StudioView;
  unreadNotifications: number;
  unreadDms: number;
  unreadChannels: number;
  me: MakerProfile;
  isLiveSession?: boolean;
  isDemoMode?: boolean;
  showEventBanner?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (view: StudioView) => void;
  onOpenComposer: () => void;
  onOpenCustomizer: () => void;
  onOpenAuth?: () => void;
  canReturnToLive?: boolean;
  onExitDemo?: () => void;
  onOpenMoodPicker?: () => void;
  onClearMood?: () => void;
  activeCall?: ActiveCallState | null;
  callDurationSec?: number;
  onToggleCallMute?: () => void;
  onToggleCallDeafen?: () => void;
  onToggleCallCamera?: () => void;
  onToggleCallScreenShare?: () => void;
  onLeaveCall?: () => void;
  onOpenActiveCall?: () => void;
}

export function LeftSidebar({
  activeView,
  unreadNotifications,
  unreadDms,
  unreadChannels,
  me,
  isLiveSession = false,
  isDemoMode = false,
  showEventBanner = true,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onOpenComposer,
  onOpenCustomizer,
  onOpenAuth,
  canReturnToLive = false,
  onExitDemo,
  onOpenMoodPicker,
  onClearMood,
  activeCall = null,
  callDurationSec = 0,
  onToggleCallMute,
  onToggleCallDeafen,
  onToggleCallCamera,
  onToggleCallScreenShare,
  onLeaveCall,
  onOpenActiveCall,
}: LeftSidebarProps) {
  const navItems: {
    id: StudioView;
    label: string;
    icon: typeof Compass;
    badge?: number;
  }[] = [
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'boards', label: 'Saved Boards', icon: Bookmark },
    { id: 'watch', label: 'Watch Together', icon: Tv },
    { id: 'channels', label: 'Chat', icon: Hash, badge: unreadChannels },
    { id: 'dms', label: 'Direct Messages', icon: MessageSquare, badge: unreadDms },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
  ];

  const handleSelect = (view: StudioView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full p-4 select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 px-1 pb-4">
        <button
          type="button"
          onClick={() => handleSelect('explore')}
          aria-label="Progress home"
          className="inline-flex items-center cursor-pointer text-left hover:opacity-85 studio-smooth"
        >
          <ProgressLogo size="md" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg"
        >
          <X size={18} />
        </button>
      </div>

      {/* Primary Action */}
      <button
        type="button"
        onClick={() => {
          onOpenComposer();
          onCloseMobile();
        }}
        className="w-full py-2.5 px-3.5 rounded-xl font-display text-xs font-semibold flex items-center justify-center gap-2 studio-smooth cursor-pointer shadow-xs mb-5 whitespace-nowrap"
        style={{
          backgroundColor: 'var(--studio-accent)',
          color: 'var(--studio-accent-ink)',
        }}
      >
        <Plus size={15} />
        <span>Log Progress</span>
      </button>

      {/* Primary Navigation */}
      <nav aria-label="Primary Sidebar" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className="w-full px-3 py-2.5 rounded-xl text-[13px] flex items-center justify-between gap-2 studio-smooth cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--studio-surface-muted)' : 'transparent',
                color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                fontWeight: active ? 600 : 500,
              }}
            >
              <span className="inline-flex items-center gap-3 min-w-0 truncate">
                <Icon size={16} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded-md shrink-0"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-3 mt-3 border-t space-y-3" style={{ borderColor: 'var(--studio-border)' }}>
          <button
            type="button"
            onClick={() => {
              onOpenCustomizer();
              onCloseMobile();
            }}
            className="w-full px-3 py-2.5 rounded-xl text-[13px] font-medium flex items-center gap-3 studio-smooth cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            <SlidersHorizontal size={16} className="shrink-0" />
            <span>Customize Studio</span>
          </button>

          {showEventBanner && <NewYearSidebarCard />}
        </div>
      </nav>

      {/* Docked Active Call Bar — theme-native Monkeytype + Discord utility */}
      {activeCall && (
        <div
          data-testid="sidebar-voice-bar"
          className="mt-3 p-3 rounded-2xl border space-y-2.5"
          style={{
            backgroundColor: 'var(--studio-surface-muted)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenActiveCall?.();
                onCloseMobile();
              }}
              className="min-w-0 flex-1 text-left cursor-pointer hover:opacity-80 studio-smooth focus-visible:outline-2 focus-visible:outline-offset-2 rounded-lg"
              style={{ outlineColor: 'var(--studio-accent)' }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Signal
                  size={13}
                  className="shrink-0"
                  style={{
                    color:
                      activeCall.status === 'connected'
                        ? 'var(--studio-online)'
                        : 'var(--studio-ink-muted)',
                  }}
                />
                <span
                  style={{
                    color:
                      activeCall.status === 'connected'
                        ? 'var(--studio-online)'
                        : 'var(--studio-ink)',
                  }}
                >
                  {activeCall.status === 'connected'
                    ? 'Connected'
                    : activeCall.status === 'calling'
                    ? 'Calling…'
                    : 'Connecting…'}
                </span>
              </div>
              <div
                className="text-[11px] truncate mt-0.5 font-mono-tabular"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {activeCall.label}
                {activeCall.status === 'connected'
                  ? ` · ${formatCallDuration(callDurationSec)}`
                  : ''}
              </div>
            </button>

            <button
              type="button"
              onClick={onLeaveCall}
              aria-label="Disconnect from call"
              title="Disconnect"
              className="w-7 h-7 rounded-full flex items-center justify-center bg-[#cf3a3e] hover:bg-[#b52f33] text-white cursor-pointer studio-smooth shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ outlineColor: '#cf3a3e' }}
            >
              <PhoneOff size={12} />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={onToggleCallMute}
              aria-pressed={activeCall.muted}
              aria-label={activeCall.muted ? 'Unmute call mic' : 'Mute call mic'}
              title={activeCall.muted ? 'Unmute' : 'Mute'}
              className="h-8 rounded-xl border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: activeCall.muted ? 'var(--studio-ink)' : 'var(--studio-surface)',
                borderColor: activeCall.muted ? 'var(--studio-ink)' : 'var(--studio-border)',
                color: activeCall.muted ? 'var(--studio-surface)' : 'var(--studio-ink)',
                outlineColor: 'var(--studio-accent)',
              }}
            >
              {activeCall.muted ? <MicOff size={13} /> : <Mic size={13} />}
            </button>
            <button
              type="button"
              onClick={onToggleCallDeafen}
              aria-pressed={activeCall.deafened}
              aria-label={activeCall.deafened ? 'Undeafen call audio' : 'Deafen call audio'}
              title={activeCall.deafened ? 'Undeafen' : 'Deafen'}
              className="h-8 rounded-xl border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: activeCall.deafened ? 'var(--studio-ink)' : 'var(--studio-surface)',
                borderColor: activeCall.deafened ? 'var(--studio-ink)' : 'var(--studio-border)',
                color: activeCall.deafened ? 'var(--studio-surface)' : 'var(--studio-ink)',
                outlineColor: 'var(--studio-accent)',
              }}
            >
              {activeCall.deafened ? <HeadphoneOff size={13} /> : <Headphones size={13} />}
            </button>
            <button
              type="button"
              onClick={onToggleCallCamera}
              aria-pressed={activeCall.videoEnabled}
              aria-label={activeCall.videoEnabled ? 'Stop camera' : 'Start camera'}
              title={activeCall.videoEnabled ? 'Stop video' : 'Start video'}
              className="h-8 rounded-xl border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: activeCall.videoEnabled
                  ? 'var(--studio-online)'
                  : 'var(--studio-surface)',
                borderColor: activeCall.videoEnabled
                  ? 'var(--studio-online)'
                  : 'var(--studio-border)',
                color: activeCall.videoEnabled ? '#ffffff' : 'var(--studio-ink)',
                outlineColor: 'var(--studio-accent)',
              }}
            >
              {activeCall.videoEnabled ? <Video size={13} /> : <VideoOff size={13} />}
            </button>
            <button
              type="button"
              onClick={onToggleCallScreenShare}
              aria-pressed={activeCall.screenSharing}
              aria-label={activeCall.screenSharing ? 'Stop sharing screen' : 'Share screen'}
              title={activeCall.screenSharing ? 'Stop sharing screen' : 'Share screen'}
              className="h-8 rounded-xl border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: activeCall.screenSharing
                  ? 'var(--studio-online)'
                  : 'var(--studio-surface)',
                borderColor: activeCall.screenSharing
                  ? 'var(--studio-online)'
                  : 'var(--studio-border)',
                color: activeCall.screenSharing ? '#ffffff' : 'var(--studio-ink)',
                outlineColor: 'var(--studio-accent)',
              }}
            >
              {activeCall.screenSharing ? <MonitorOff size={13} /> : <MonitorUp size={13} />}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Profile or Create Account Card */}
      <div className="mt-3 space-y-2">
        {!isLiveSession && !isDemoMode ? (
          <div
            className="p-3.5 rounded-2xl border space-y-3 text-center"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-center">
              <img
                src="/assets/aistudio/default_572b07e7.jpg"
                alt="Default avatar"
                className="w-12 h-12 rounded-full object-cover border shadow-xs"
                style={{ borderColor: 'var(--studio-border)' }}
              />
            </div>
            <div className="space-y-1">
              <div className="font-display text-xs font-semibold">Join Progress</div>
              <div
                className="text-[11px] leading-relaxed"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Create an account or sign in to post, chat, and build.
              </div>
            </div>
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onOpenAuth?.();
                  onCloseMobile();
                }}
                className="w-full py-2 px-3 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenAuth?.();
                  onCloseMobile();
                }}
                className="w-full py-1.5 px-3 rounded-xl border text-[11px] font-medium studio-smooth cursor-pointer"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface)',
                  color: 'var(--studio-ink)',
                }}
              >
                Sign In
              </button>
            </div>
          </div>
        ) : (
          <>
            {isDemoMode && canReturnToLive && onExitDemo && (
              <button
                type="button"
                onClick={() => {
                  onExitDemo();
                  onCloseMobile();
                }}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 studio-smooth cursor-pointer whitespace-nowrap mb-2"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                <LogIn size={14} />
                <span>Back to live site</span>
              </button>
            )}

            {onOpenMoodPicker && me.online && (
              <div
                className="w-full rounded-xl border flex items-center gap-1 overflow-hidden"
                style={{
                  backgroundColor: me.customMood
                    ? 'var(--studio-surface-muted)'
                    : 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpenMoodPicker();
                    onCloseMobile();
                  }}
                  aria-label={me.customMood ? 'Edit custom status mood' : 'Set custom status mood'}
                  className="flex-1 min-w-0 px-2.5 py-2 flex items-center gap-2 text-left text-xs studio-smooth cursor-pointer hover:opacity-85"
                >
                  {me.customMood?.stickerUrl ? (
                    <img
                      src={me.customMood.stickerUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 object-contain shrink-0"
                    />
                  ) : (
                    <SmilePlus
                      size={14}
                      className="shrink-0"
                      style={{ color: 'var(--studio-accent)' }}
                    />
                  )}
                  <span
                    className="truncate font-medium"
                    style={{
                      color: me.customMood ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                    }}
                  >
                    {me.customMood ? me.customMood.text || 'Mood set' : 'Set status mood...'}
                  </span>
                </button>
                {me.customMood && onClearMood && (
                  <button
                    type="button"
                    onClick={onClearMood}
                    aria-label="Clear status mood"
                    title="Clear status"
                    className="p-2 opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => handleSelect('profile')}
              className="w-full p-2.5 rounded-xl border flex items-center gap-2.5 text-left studio-smooth cursor-pointer"
              style={{
                backgroundColor:
                  activeView === 'profile'
                    ? 'var(--studio-surface-muted)'
                    : 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <MakerAvatar maker={me} size="md" showOnlineDot />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold truncate flex items-center">
                  <span className="truncate">{me.name}</span>
                  <DisplayBadgeIcon badgeId={me.displayBadge} size={13} />
                </div>
                <div
                  className="text-[11px] font-mono-tabular truncate"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  @{me.handle} · {me.streakDays}d streak
                </div>
              </div>
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        className="hidden lg:block w-[236px] shrink-0 border-r sticky top-0 h-screen"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/50 backdrop-blur-xs"
          onClick={onCloseMobile}
        >
          <aside
            className="w-[260px] h-full border-r shadow-xl"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
