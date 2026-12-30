import { RefreshCw, WifiOff } from 'lucide-react';

interface ErrorStateScreenProps {
  title?: string;
  description?: string;
  retrying?: boolean;
  onRetry: () => void;
}

export function ErrorStateScreen({
  title = 'Unable to reach Progress right now',
  description = 'The server may still be waking up or your connection was interrupted. Give it a moment and try again.',
  retrying = false,
  onRetry,
}: ErrorStateScreenProps) {
  return (
    <div
      className="max-w-lg mx-auto my-8 sm:my-12 rounded-2xl border p-8 text-center space-y-4"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
      role="alert"
    >
      <div
        className="w-11 h-11 mx-auto rounded-2xl border flex items-center justify-center"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-accent)',
        }}
      >
        <WifiOff size={20} />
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

      <div className="pt-1">
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer disabled:opacity-60 whitespace-nowrap"
          style={{
            backgroundColor: 'var(--studio-accent)',
            color: 'var(--studio-accent-ink)',
          }}
        >
          <RefreshCw size={14} className={retrying ? 'animate-spin' : ''} />
          <span>{retrying ? 'Reconnecting…' : 'Retry connection'}</span>
        </button>
      </div>
    </div>
  );
}
