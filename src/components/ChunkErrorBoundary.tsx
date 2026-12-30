import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface ChunkErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ChunkErrorBoundaryState {
  hasError: boolean;
}

export class ChunkErrorBoundary extends Component<
  ChunkErrorBoundaryProps,
  ChunkErrorBoundaryState
> {
  state: ChunkErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ChunkErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled cleanly via inline retry UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="max-w-md mx-auto my-10 rounded-2xl border p-6 text-center space-y-3"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
          role="alert"
        >
          <h2 className="font-display text-base font-bold">
            {this.props.fallbackTitle || 'View failed to load'}
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
            A connection hiccup interrupted loading this section. Retry or reload the page.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer studio-smooth"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              <RefreshCw size={13} />
              <span>Try again</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
