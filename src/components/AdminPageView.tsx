import { ArrowLeft, ChevronRight, Shield, ShieldCheck } from 'lucide-react';
import type { MakerProfile, ProgressPin, StudioPreferences } from '../types/studio';
import type {
  AdminNotifyPayload,
  AnnouncementTone,
  MaintenanceConfig,
  ReportStatus,
  SiteAnnouncement,
  UserReport,
} from '../utils/adminSuite';
import { AdminPanel, hasAdminAccess } from './AdminPanel';

interface AdminPageViewProps {
  me: MakerProfile;
  makers: MakerProfile[];
  pins: ProgressPin[];
  preferences: StudioPreferences;
  dailyPrompt: string | null;
  maintenance: MaintenanceConfig;
  announcement: SiteAnnouncement | null;
  reports: UserReport[];
  reportsLoading?: boolean;
  sentNotifications: AdminNotifyPayload[];
  everyoneCooldownUntilMs?: number;
  isLiveSession: boolean;
  isDemoMode?: boolean;
  canReturnToLive?: boolean;
  onBackToSettings: () => void;
  onOpenPin: (pinId: string) => void;
  onDeletePin: (pinId: string) => void;
  onOpenPublicProfile: (handle: string) => void;
  onUpdateMemberRole: (makerId: string, adminRole: string) => Promise<boolean> | void;
  onToggleMemberBadge: (makerId: string, badgeId: string) => Promise<boolean> | void;
  onToggleMemberLock: (makerId: string, locked: boolean, reason?: string) => void;
  onToggleMemberBan: (makerId: string, banned: boolean, reason?: string) => void;
  onUpdateDailyPrompt: (prompt: string | null) => void;
  onUpdatePreferences: (patch: Partial<StudioPreferences>) => void;
  onUpdateMaintenance: (enabled: boolean) => void;
  onUpdateAnnouncement: (announcement: {
    enabled: boolean;
    title: string;
    body?: string;
    tone: AnnouncementTone;
    dismissible: boolean;
  } | null) => void;
  onSendNotification: (payload: {
    header: string;
    body?: string;
    recipients: 'everyone' | string[];
    asSystem?: boolean;
  }) => void;
  onUpdateReportStatus: (reportId: string, status: ReportStatus) => void;
  onRefreshReports?: () => void;
  onEnterDemo?: () => void;
  onExitDemo?: () => void;
  onResetDemo?: () => void;
  onOpenExplore?: () => void;
}

export function AdminPageView({
  me,
  makers,
  pins,
  preferences,
  dailyPrompt,
  maintenance,
  announcement,
  reports,
  reportsLoading = false,
  sentNotifications,
  everyoneCooldownUntilMs = 0,
  isLiveSession,
  isDemoMode = false,
  canReturnToLive = false,
  onBackToSettings,
  onOpenPin,
  onDeletePin,
  onOpenPublicProfile,
  onUpdateMemberRole,
  onToggleMemberBadge,
  onToggleMemberLock,
  onToggleMemberBan,
  onUpdateDailyPrompt,
  onUpdatePreferences,
  onUpdateMaintenance,
  onUpdateAnnouncement,
  onSendNotification,
  onUpdateReportStatus,
  onRefreshReports,
  onEnterDemo,
  onExitDemo,
  onResetDemo,
  onOpenExplore,
}: AdminPageViewProps) {
  const authorized = hasAdminAccess(me, isLiveSession);

  if (!authorized) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 space-y-6">
        <button
          type="button"
          onClick={onBackToSettings}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer studio-smooth hover:opacity-80"
          style={{
            borderColor: 'var(--studio-border)',
            backgroundColor: 'var(--studio-surface)',
          }}
        >
          <ArrowLeft size={14} />
          <span>Back to Settings</span>
        </button>

        <div
          className="p-8 rounded-2xl border text-center space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div
            className="w-12 h-12 rounded-2xl border mx-auto flex items-center justify-center"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-accent)',
            }}
          >
            <Shield size={24} />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold">Admin Access Required</h1>
            <p
              className="text-xs max-w-md mx-auto leading-relaxed"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              This page is reserved for administrators and moderators. You can request elevated permissions from a studio administrator.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={onBackToSettings}
              className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer studio-smooth"
              style={{
                backgroundColor: 'var(--studio-ink)',
                color: 'var(--studio-surface)',
              }}
            >
              Return to Settings
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      {/* Top Breadcrumb & Navigation Bar */}
      <div
        className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 shadow-xs"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onBackToSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold studio-smooth cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink)',
            }}
          >
            <ArrowLeft size={14} />
            <span>Settings</span>
          </button>
          <ChevronRight size={13} className="opacity-40" />
          <span className="font-semibold flex items-center gap-1.5">
            <ShieldCheck size={14} style={{ color: 'var(--studio-accent)' }} />
            <span>Admin Panel</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider border"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-accent)',
            }}
          >
            {me.adminRole || (isLiveSession ? 'Admin' : 'Owner (Demo)')}
          </span>
          <span
            className="text-[11px] font-mono-tabular"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            @{me.handle}
          </span>
        </div>
      </div>

      {/* Admin Panel Workspace */}
      <div
        className="p-6 rounded-2xl border shadow-sm"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <AdminPanel
          me={me}
          makers={makers}
          pins={pins}
          preferences={preferences}
          dailyPrompt={dailyPrompt}
          maintenance={maintenance}
          announcement={announcement}
          reports={reports}
          reportsLoading={reportsLoading}
          sentNotifications={sentNotifications}
          everyoneCooldownUntilMs={everyoneCooldownUntilMs}
          isLiveSession={isLiveSession}
          isDemoMode={isDemoMode}
          canReturnToLive={canReturnToLive}
          onOpenPin={onOpenPin}
          onDeletePin={onDeletePin}
          onOpenPublicProfile={onOpenPublicProfile}
          onUpdateMemberRole={onUpdateMemberRole}
          onToggleMemberBadge={onToggleMemberBadge}
          onToggleMemberLock={onToggleMemberLock}
          onToggleMemberBan={onToggleMemberBan}
          onUpdateDailyPrompt={onUpdateDailyPrompt}
          onUpdatePreferences={onUpdatePreferences}
          onUpdateMaintenance={onUpdateMaintenance}
          onUpdateAnnouncement={onUpdateAnnouncement}
          onSendNotification={onSendNotification}
          onUpdateReportStatus={onUpdateReportStatus}
          onRefreshReports={onRefreshReports}
          onEnterDemo={onEnterDemo}
          onExitDemo={onExitDemo}
          onResetDemo={onResetDemo}
          onOpenExplore={onOpenExplore}
        />
      </div>
    </div>
  );
}
