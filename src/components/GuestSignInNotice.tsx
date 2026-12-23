import { LogIn, type LucideIcon } from 'lucide-react';

interface GuestSignInNoticeProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onSignIn: () => void;
  onExplore?: () => void;
}

export function GuestSignInNotice({
  icon: Icon,
  title,
  description,
  onSignIn,
  onExplore,
}: GuestSignInNoticeProps) {
  return (
    <div
      className="max-w-lg mx-auto my-8 sm:my-12 rounded-2xl border p-8 text-center space-y-4"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
      data-testid="guest-signin-notice"
    >
      <div
        className="w-11 h-11 mx-auto rounded-2xl border flex items-center justify-center"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-accent)',
        }}
      >
        <Icon size={20} />
      </div>

      <div className="space-y-1.5">
        <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
        <p
          className="text-sm leading-relaxed max-w-sm mx-auto"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--studio-accent)',
            color: 'var(--studio-accent-ink)',
          }}
        >
          <LogIn size={14} />
          <span>Sign in to Progress</span>
        </button>

        {onExplore && (
          <button
            type="button"
            onClick={onExplore}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <span>Browse posts</span>
          </button>
        )}
      </div>
    </div>
  );
}
