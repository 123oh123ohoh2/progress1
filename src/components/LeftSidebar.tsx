import {
  Bell,
  Bookmark,
  Compass,
  Hash,
  LogIn,
  MessageSquare,
  Plus,
  SlidersHorizontal,
  Tv,
  X,
} from 'lucide-react';
import type { MakerProfile, StudioView } from '../types/studio';
import { MakerAvatar } from './MakerAvatar';
import { ProgressLogo } from './ProgressLogo';
import { DisplayBadgeIcon } from './UserBadges';

interface LeftSidebarProps {
  activeView: StudioView;
  unreadNotifications: number;
  unreadDms: number;
  unreadChannels: number;
  me: MakerProfile;
  isLiveSession?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (view: StudioView) => void;
  onOpenComposer: () => void;
  onOpenCustomizer: () => void;
  onOpenAuth?: () => void;
}

export function LeftSidebar({
  activeView,
  unreadNotifications,
  unreadDms,
  unreadChannels,
  me,
  isLiveSession = false,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onOpenComposer,
  onOpenCustomizer,
  onOpenAuth,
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
      <nav aria-label="Primary Sidebar" className="flex-1 space-y-1">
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

        <div className="pt-3 mt-3 border-t" style={{ borderColor: 'var(--studio-border)' }}>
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
        </div>
      </nav>

      {/* Bottom Current User Profile + Optional Sign In */}
      <div className="mt-4 space-y-2">
        {!isLiveSession && onOpenAuth && (
          <button
            type="button"
            onClick={() => {
              onOpenAuth();
              onCloseMobile();
            }}
            className="w-full px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 studio-smooth cursor-pointer whitespace-nowrap"
            style={{
              borderColor: 'var(--studio-border)',
              backgroundColor: 'var(--studio-surface-muted)',
              color: 'var(--studio-ink)',
            }}
          >
            <LogIn size={14} />
            <span>Sign in to Progress</span>
          </button>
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
          <MakerAvatar maker={me} size="md" />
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
