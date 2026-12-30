import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { ReportTargetType } from '../utils/adminSuite';

const REPORT_REASONS = [
  'Spam or misleading',
  'Harassment or hate speech',
  'Inappropriate content',
  'Impersonation',
  'Other',
];

interface ReportModalProps {
  open: boolean;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  targetHandle?: string;
  onClose: () => void;
  onSubmit: (payload: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    targetHandle?: string;
    reason: string;
    details?: string;
  }) => void;
}

export function ReportModal({
  open,
  targetType,
  targetId,
  targetLabel,
  targetHandle,
  onClose,
  onSubmit,
}: ReportModalProps) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      targetType,
      targetId,
      targetLabel,
      targetHandle,
      reason,
      details: details.trim() || undefined,
    });
    setDetails('');
    setReason(REPORT_REASONS[0]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Report ${targetType}`}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-rose-500/12 text-rose-500">
              <Flag size={16} />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold">
                Report {targetType === 'pin' ? 'post' : targetType === 'user' ? 'member' : 'message'}
              </h2>
              <p
                className="text-xs truncate max-w-[260px]"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {targetLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold block">Reason</label>
          <div className="space-y-1.5">
            {REPORT_REASONS.map((r) => {
              const selected = reason === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className="w-full px-3 py-2 rounded-xl border text-left text-xs font-medium studio-smooth cursor-pointer"
                  style={{
                    borderColor: selected ? '#e11d48' : 'var(--studio-border)',
                    backgroundColor: selected
                      ? 'rgba(225, 29, 72, 0.1)'
                      : 'var(--studio-surface-muted)',
                    color: selected ? '#e11d48' : 'var(--studio-ink)',
                  }}
                >
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="report-details" className="text-xs font-semibold block">
            Additional details (optional)
          </label>
          <textarea
            id="report-details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={3}
            maxLength={400}
            placeholder="Share any context to help moderators review this..."
            className="w-full p-3 rounded-xl border text-xs resize-none focus:outline-none"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink)',
            }}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer studio-smooth hover:opacity-80"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer studio-smooth"
          >
            Submit report
          </button>
        </div>
      </form>
    </div>
  );
}
