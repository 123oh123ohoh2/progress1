import { useMemo, useState } from 'react';
import {
  AtSign,
  Award,
  Bookmark,
  CheckCheck,
  ChevronRight,
  Flame,
  Heart,
  Megaphone,
  MessageCircle,
  Play,
  UserPlus,
} from 'lucide-react';
import type { MakerProfile, NotificationItem } from '../types/studio';
import { MakerAvatar } from './MakerAvatar';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  makersById: Record<string, MakerProfile>;
  onMarkAllRead: () => void;
  onOpenNotification: (item: NotificationItem) => void;
}

export function NotificationsView({
  notifications,
  makersById,
  onMarkAllRead,
  onOpenNotification,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const makersByLowerKey = useMemo(() => {
    const map = new Map<string, MakerProfile>();
    Object.values(makersById).forEach((m) => {
      map.set(m.id.toLowerCase(), m);
      map.set(m.handle.toLowerCase(), m);
    });
    return map;
  }, [makersById]);

  const visible =
    filter === 'unread'
      ? notifications.filter((n) => !n.read)
      : notifications;

  const renderIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'like':
        return <Heart size={14} className="text-rose-500" />;
      case 'comment':
        return <MessageCircle size={14} />;
      case 'save':
        return <Bookmark size={14} />;
      case 'watch':
        return <Play size={14} />;
      case 'follow':
        return <UserPlus size={14} />;
      case 'mention':
        return <AtSign size={14} />;
      case 'badge':
        return <Award size={14} className="text-amber-500" />;
      case 'streak':
        return <Flame size={14} className="text-orange-500" />;
      case 'admin':
        return <Megaphone size={14} style={{ color: 'var(--studio-accent)' }} />;
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--studio-ink-muted)' }}>
            Activity across your build logs, saved boards, and live sessions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="px-3 py-1 rounded-lg text-xs font-semibold studio-smooth cursor-pointer"
              style={{
                backgroundColor:
                  filter === 'all' ? 'var(--studio-ink)' : 'transparent',
                color:
                  filter === 'all'
                    ? 'var(--studio-surface)'
                    : 'var(--studio-ink-muted)',
              }}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className="px-3 py-1 rounded-lg text-xs font-semibold studio-smooth cursor-pointer"
              style={{
                backgroundColor:
                  filter === 'unread' ? 'var(--studio-ink)' : 'transparent',
                color:
                  filter === 'unread'
                    ? 'var(--studio-surface)'
                    : 'var(--studio-ink-muted)',
              }}
            >
              Unread
            </button>
          </div>

          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <CheckCheck size={14} />
            <span>Mark all read</span>
          </button>
        </div>
      </div>

      <div
        className="rounded-2xl border divide-y overflow-hidden"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {visible.length === 0 ? (
          <div className="p-10 text-center text-sm" style={{ color: 'var(--studio-ink-muted)' }}>
            You’re completely caught up.
          </div>
        ) : (
          visible.map((item) => {
            const actor =
              makersById[item.actorId] ||
              makersByLowerKey.get(item.actorId.toLowerCase());
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenNotification(item)}
                className="group w-full p-4 text-left flex items-center justify-between gap-4 studio-smooth cursor-pointer hover:opacity-90"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: item.read
                    ? 'transparent'
                    : 'var(--studio-surface-muted)',
                }}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {item.type !== 'badge' && !item.isSystem && (
                    <MakerAvatar maker={actor} size="lg" />
                  )}
                  <div className="min-w-0">
                    {item.type === 'admin' ? (
                      <>
                        <p className="text-sm leading-snug font-semibold">
                          {item.title || item.message}
                        </p>
                        {item.body && (
                          <p
                            className="text-xs leading-relaxed mt-0.5 whitespace-pre-wrap"
                            style={{ color: 'var(--studio-ink-muted)' }}
                          >
                            {item.body}
                          </p>
                        )}
                      </>
                    ) : item.type === 'badge' ? (
                      <p className="text-sm leading-snug">
                        <span className="font-semibold">
                          {item.message}
                        </span>
                      </p>
                    ) : (
                      <p className="text-sm leading-snug">
                        <span className="font-semibold">
                          {actor?.name ?? item.actorId ?? 'Someone'}
                        </span>{' '}
                        <span style={{ color: 'var(--studio-ink-muted)' }}>
                          {item.message}
                        </span>
                      </p>
                    )}
                    <div
                      className="mt-1 flex items-center gap-2 text-xs font-mono-tabular"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      {renderIcon(item.type)}
                      <span>{item.createdAt}</span>
                      {!item.read && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span style={{ color: 'var(--studio-accent)' }}>Unread</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <ChevronRight
                  size={15}
                  className="shrink-0 opacity-0 group-hover:opacity-60 transition-opacity"
                  style={{ color: 'var(--studio-ink-muted)' }}
                />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
