import { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  Compass,
  Hash,
  MessageSquare,
  Palette,
  Plus,
  Search,
  Tv,
} from 'lucide-react';
import { STUDIO_THEMES } from '../data/seedData';
import type { StudioView, ThemeId } from '../types/studio';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: StudioView) => void;
  onSelectTheme: (themeId: ThemeId) => void;
  onOpenComposer: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onSelectTheme,
  onOpenComposer,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const actions = [
    { id: 'new', label: 'Log New Progress Pin', icon: Plus, run: () => onOpenComposer() },
    { id: 'explore', label: 'Go to Explore Masonry Feed', icon: Compass, run: () => onNavigate('explore') },
    { id: 'boards', label: 'Go to Saved Boards', icon: Bookmark, run: () => onNavigate('boards') },
    { id: 'watch', label: 'Join Watch Together Room', icon: Tv, run: () => onNavigate('watch') },
    { id: 'channels', label: 'Open Community Chat Channels', icon: Hash, run: () => onNavigate('channels') },
    { id: 'dms', label: 'Open Direct Messages', icon: MessageSquare, run: () => onNavigate('dms') },
    { id: 'notifs', label: 'Open Notifications', icon: Bell, run: () => onNavigate('notifications') },
    ...STUDIO_THEMES.map((t) => ({
      id: `theme-${t.id}`,
      label: `Switch Theme: ${t.name}`,
      icon: Palette,
      run: () => onSelectTheme(t.id),
    })),
  ].filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border overflow-hidden shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center gap-3"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <Search size={16} style={{ color: 'var(--studio-ink-muted)' }} />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, action, or theme..."
            aria-label="Command palette search"
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <kbd
            className="text-[11px] font-mono-tabular px-1.5 py-0.5 rounded border"
            style={{
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink-muted)',
            }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto studio-scrollbar p-2 space-y-0.5">
          {actions.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
              No matching commands
            </div>
          ) : (
            actions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-left text-sm flex items-center gap-3 studio-smooth cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'transparent' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--studio-surface-muted)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <Icon size={15} style={{ color: 'var(--studio-accent)' }} />
                  <span>{item.label}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
