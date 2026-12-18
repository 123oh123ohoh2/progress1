import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, LogIn, UserPlus, X } from 'lucide-react';
import { LOGO_COMPANION_STICKER } from '../data/stickers';
import { loginAccount, signupAccount } from '../services/progressApi';
import type { BackendUser } from '../utils/backendAdapter';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  onClose: () => void;
  onAuthenticated: (user: BackendUser) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
      setWakingServer(false);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!submitting) {
      setWakingServer(false);
      return;
    }
    const timer = window.setTimeout(() => setWakingServer(true), 3800);
    return () => window.clearTimeout(timer);
  }, [submitting]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);

    const result =
      mode === 'login'
        ? await loginAccount(username, password)
        : await signupAccount(username, displayName, password);

    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setPassword('');
    onAuthenticated(result.user);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border overflow-hidden shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <img
              src={LOGO_COMPANION_STICKER}
              alt=""
              className="w-7 h-7 object-contain"
            />
            <div>
              <h2 id="auth-modal-title" className="font-display text-base font-bold leading-tight">
                {mode === 'login' ? 'Sign in to Progress' : 'Create your account'}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                Connect to progressing.online
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div
            className="grid grid-cols-2 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
          >
            {(['login', 'signup'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setError('');
                  }}
                  className="py-1.5 rounded-lg text-xs font-semibold studio-smooth cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--studio-surface)' : 'transparent',
                    color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                  }}
                >
                  {tab === 'login' ? 'Sign in' : 'Create account'}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="p-3 rounded-xl text-xs font-medium bg-rose-500/15 text-rose-500">
              {error}
            </div>
          )}

          {wakingServer && (
            <div
              className="p-3 rounded-xl text-xs font-medium flex items-center gap-2 border"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <Loader2 size={14} className="animate-spin shrink-0" />
              <span>Waking up the Progress server (can take ~15s on first load)...</span>
            </div>
          )}

          <div>
            <label htmlFor="auth-username" className="block text-xs font-semibold mb-1.5">
              Username
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError('');
              }}
              placeholder="e.g. mara"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-transparent focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          </div>

          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold mb-1.5">
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setError('');
                }}
                placeholder="How makers see you"
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder={mode === 'signup' ? '8+ chars with a letter and number' : 'Your password'}
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-transparent focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          </div>

          <div className="pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              Stay in Demo
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              {submitting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : mode === 'login' ? (
                <LogIn size={14} />
              ) : (
                <UserPlus size={14} />
              )}
              <span>
                {submitting
                  ? 'Connecting...'
                  : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
