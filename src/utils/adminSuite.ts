import type { NotificationItem } from '../types/studio';

export const APPEAL_FORM_URL = 'https://forms.gle/yvZEye9m6fV6EvMm8';

export const ADMIN_MOD_STATE_PREFIX = '[[admin-mod:v1]]';
export const ADMIN_NOTIFY_PREFIX = '[[admin-notify:v1]]';
export const ADMIN_REPORT_PREFIX = '[[admin-report:v1]]';
export const ADMIN_REPORT_STATUS_PREFIX = '[[admin-report-status:v1]]';

const GLOBAL_ADMIN_STATE_KEY = 'progress:global-admin-state:v1';
const ADMIN_NOTIFY_LOG_KEY = 'progress:admin-notify-log:v1';
const ADMIN_SEEN_NOTIFY_KEY = 'progress:admin-seen-notify-ids:v1';
const ADMIN_REPORTS_KEY = 'progress:admin-reports:v1';
const DISMISSED_ANNOUNCEMENT_KEY = 'progress:dismissed-announcement-id:v1';
const EVERYONE_COOLDOWN_KEY = 'progress:notify-everyone-cooldown:v1';

export const EVERYONE_NOTIFY_COOLDOWN_MS = 30 * 60 * 1000;

export interface ModerationEntry {
  locked?: boolean;
  banned?: boolean;
  reason?: string;
  updatedAtMs: number;
  updatedBy?: string;
}

export interface MaintenanceConfig {
  enabled: boolean;
  message?: string;
  updatedAtMs: number;
  updatedBy?: string;
}

export type AnnouncementTone =
  | 'blue'
  | 'yellow'
  | 'red'
  | 'green'
  | 'info'
  | 'warning'
  | 'urgent';

export type HintPopupColor = 'blue' | 'yellow' | 'red' | 'green';

export function normalizeHintColor(tone?: string | null): HintPopupColor {
  switch ((tone ?? '').toLowerCase()) {
    case 'yellow':
    case 'warning':
      return 'yellow';
    case 'red':
    case 'urgent':
      return 'red';
    case 'green':
      return 'green';
    case 'blue':
    case 'info':
    default:
      return 'blue';
  }
}

export interface SiteAnnouncement {
  id: string;
  title: string;
  body?: string;
  tone: AnnouncementTone;
  dismissible: boolean;
  enabled: boolean;
  updatedAtMs: number;
  updatedBy?: string;
}

export interface GlobalAdminState {
  moderation: Record<string, ModerationEntry>;
  maintenance: MaintenanceConfig;
  announcement: SiteAnnouncement | null;
  updatedAtMs: number;
}

export interface AdminNotifyPayload {
  id: string;
  kind: 'broadcast' | 'badge';
  header: string;
  body?: string;
  badgeId?: string;
  badgeLabel?: string;
  recipients: 'everyone' | string[];
  actorHandle: string;
  actorName?: string;
  asSystem?: boolean;
  createdAtMs: number;
}

export type ReportTargetType = 'pin' | 'user' | 'chat';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface UserReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  targetHandle?: string;
  reason: string;
  details?: string;
  room?: string;
  messageBody?: string;
  source?: 'backend' | 'local';
  reporterHandle: string;
  status: ReportStatus;
  createdAtMs: number;
  resolvedAtMs?: number;
  resolvedBy?: string;
}

export interface ReportStatusUpdate {
  reportId: string;
  status: ReportStatus;
  resolvedAtMs: number;
  resolvedBy?: string;
}

export function normalizeHandleKey(handle?: string | null): string {
  return (handle ?? '').trim().replace(/^@/, '').toLowerCase();
}

export function isAdminProtocolBody(body?: string | null): boolean {
  if (!body || typeof body !== 'string') return false;
  return (
    body.startsWith(ADMIN_MOD_STATE_PREFIX) ||
    body.startsWith(ADMIN_NOTIFY_PREFIX) ||
    body.startsWith(ADMIN_REPORT_PREFIX) ||
    body.startsWith(ADMIN_REPORT_STATUS_PREFIX)
  );
}

export function emptyGlobalAdminState(): GlobalAdminState {
  return {
    moderation: {},
    maintenance: {
      enabled: false,
      message: '',
      updatedAtMs: 0,
    },
    announcement: null,
    updatedAtMs: 0,
  };
}

export function encodeAdminStateEvent(state: GlobalAdminState): string {
  return `${ADMIN_MOD_STATE_PREFIX}${JSON.stringify(state)}`;
}

export function decodeAdminStateMessage(
  body?: string | null,
  fallbackCreatedAt?: string
): GlobalAdminState | null {
  if (!body || typeof body !== 'string' || !body.startsWith(ADMIN_MOD_STATE_PREFIX)) {
    return null;
  }
  const raw = body.slice(ADMIN_MOD_STATE_PREFIX.length).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GlobalAdminState>;
    if (!parsed || typeof parsed !== 'object') return null;
    const fallbackMs = fallbackCreatedAt ? Date.parse(fallbackCreatedAt) : NaN;
    const updatedAtMs =
      typeof parsed.updatedAtMs === 'number' && Number.isFinite(parsed.updatedAtMs)
        ? parsed.updatedAtMs
        : Number.isFinite(fallbackMs)
        ? fallbackMs
        : Date.now();
    return {
      moderation:
        parsed.moderation && typeof parsed.moderation === 'object'
          ? parsed.moderation
          : {},
      maintenance:
        parsed.maintenance && typeof parsed.maintenance === 'object'
          ? {
              enabled: Boolean(parsed.maintenance.enabled),
              message:
                typeof parsed.maintenance.message === 'string'
                  ? parsed.maintenance.message
                  : '',
              updatedAtMs:
                typeof parsed.maintenance.updatedAtMs === 'number'
                  ? parsed.maintenance.updatedAtMs
                  : updatedAtMs,
              updatedBy: parsed.maintenance.updatedBy,
            }
          : { enabled: false, message: '', updatedAtMs: 0 },
      announcement:
        parsed.announcement && typeof parsed.announcement === 'object'
          ? {
              id:
                typeof parsed.announcement.id === 'string' && parsed.announcement.id
                  ? parsed.announcement.id
                  : `ann-${updatedAtMs}`,
              title:
                typeof parsed.announcement.title === 'string'
                  ? parsed.announcement.title
                  : '',
              body:
                typeof parsed.announcement.body === 'string'
                  ? parsed.announcement.body
                  : '',
              tone: normalizeHintColor(parsed.announcement.tone),
              dismissible: parsed.announcement.dismissible !== false,
              enabled: Boolean(parsed.announcement.enabled),
              updatedAtMs:
                typeof parsed.announcement.updatedAtMs === 'number'
                  ? parsed.announcement.updatedAtMs
                  : updatedAtMs,
              updatedBy: parsed.announcement.updatedBy,
            }
          : null,
      updatedAtMs,
    };
  } catch {
    return null;
  }
}

export function mergeGlobalAdminState(
  current: GlobalAdminState,
  incoming: GlobalAdminState
): GlobalAdminState {
  const nextMod: Record<string, ModerationEntry> = { ...current.moderation };
  for (const [rawKey, entry] of Object.entries(incoming.moderation ?? {})) {
    const key = normalizeHandleKey(rawKey);
    if (!key || !entry) continue;
    const prev = nextMod[key];
    if (!prev || (entry.updatedAtMs ?? 0) >= (prev.updatedAtMs ?? 0)) {
      nextMod[key] = entry;
    }
  }
  const nextMaintenance =
    (incoming.maintenance?.updatedAtMs ?? 0) >= (current.maintenance?.updatedAtMs ?? 0)
      ? incoming.maintenance
      : current.maintenance;

  const incomingAnnMs = incoming.announcement?.updatedAtMs ?? 0;
  const currentAnnMs = current.announcement?.updatedAtMs ?? 0;
  const nextAnnouncement =
    incomingAnnMs >= currentAnnMs
      ? incoming.announcement
      : current.announcement;

  return {
    moderation: nextMod,
    maintenance: nextMaintenance,
    announcement: nextAnnouncement,
    updatedAtMs: Math.max(current.updatedAtMs ?? 0, incoming.updatedAtMs ?? 0),
  };
}

export function reconcileAdminStateMessages(
  current: GlobalAdminState,
  msgs: { body?: string | null; createdAt?: string }[]
): GlobalAdminState {
  let latest = current;
  for (const m of msgs) {
    const decoded = decodeAdminStateMessage(m.body, m.createdAt);
    if (!decoded) continue;
    latest = mergeGlobalAdminState(latest, decoded);
  }
  return latest;
}

export function loadGlobalAdminState(): GlobalAdminState {
  if (typeof window === 'undefined') return emptyGlobalAdminState();
  try {
    const raw = window.localStorage.getItem(GLOBAL_ADMIN_STATE_KEY);
    if (!raw) return emptyGlobalAdminState();
    const parsed = JSON.parse(raw) as Partial<GlobalAdminState>;
    if (!parsed || typeof parsed !== 'object') return emptyGlobalAdminState();
    return mergeGlobalAdminState(emptyGlobalAdminState(), {
      moderation: parsed.moderation ?? {},
      maintenance: parsed.maintenance ?? { enabled: false, message: '', updatedAtMs: 0 },
      announcement: parsed.announcement ?? null,
      updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : 0,
    });
  } catch {
    return emptyGlobalAdminState();
  }
}

export function saveGlobalAdminState(state: GlobalAdminState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GLOBAL_ADMIN_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function encodeAdminNotifyEvent(payload: AdminNotifyPayload): string {
  return `${ADMIN_NOTIFY_PREFIX}${JSON.stringify(payload)}`;
}

export function decodeAdminNotifyMessage(
  body?: string | null
): AdminNotifyPayload | null {
  if (!body || typeof body !== 'string' || !body.startsWith(ADMIN_NOTIFY_PREFIX)) {
    return null;
  }
  const raw = body.slice(ADMIN_NOTIFY_PREFIX.length).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AdminNotifyPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.id !== 'string' || !parsed.id.trim()) return null;
    if (typeof parsed.header !== 'string' || !parsed.header.trim()) return null;
    const recipients =
      parsed.recipients === 'everyone'
        ? 'everyone'
        : Array.isArray(parsed.recipients)
        ? parsed.recipients
            .filter((r): r is string => typeof r === 'string' && Boolean(r.trim()))
            .map(normalizeHandleKey)
        : 'everyone';
    return {
      id: parsed.id,
      kind: parsed.kind === 'badge' ? 'badge' : 'broadcast',
      header: parsed.header.trim(),
      ...(typeof parsed.body === 'string' && parsed.body.trim()
        ? { body: parsed.body.trim() }
        : {}),
      ...(typeof parsed.badgeId === 'string' ? { badgeId: parsed.badgeId } : {}),
      ...(typeof parsed.badgeLabel === 'string'
        ? { badgeLabel: parsed.badgeLabel }
        : {}),
      recipients,
      actorHandle: normalizeHandleKey(parsed.actorHandle) || 'progress',
      ...(typeof parsed.actorName === 'string'
        ? { actorName: parsed.actorName }
        : {}),
      ...(typeof parsed.asSystem === 'boolean'
        ? { asSystem: parsed.asSystem }
        : {}),
      createdAtMs:
        typeof parsed.createdAtMs === 'number' && Number.isFinite(parsed.createdAtMs)
          ? parsed.createdAtMs
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function isNotifyTargetedToHandle(
  payload: AdminNotifyPayload,
  handle?: string | null
): boolean {
  if (payload.recipients === 'everyone') return true;
  const norm = normalizeHandleKey(handle);
  if (!norm) return false;
  return payload.recipients.some((r) => normalizeHandleKey(r) === norm);
}

export function mapAdminNotifyToNotificationItem(
  payload: AdminNotifyPayload,
  read = false
): NotificationItem {
  const isBadge = payload.kind === 'badge';
  return {
    id: `admin-notif-${payload.id}`,
    type: isBadge ? 'badge' : 'admin',
    actorId: payload.actorHandle || 'progress',
    title: payload.header,
    message: isBadge
      ? payload.badgeLabel
        ? `You've been awarded "${payload.badgeLabel}"!`
        : payload.header
      : payload.header,
    ...(payload.body ? { body: payload.body } : {}),
    ...(payload.badgeLabel ? { badgeLabel: payload.badgeLabel } : {}),
    isSystem: isBadge || Boolean(payload.asSystem),
    createdAt: formatShortAgo(payload.createdAtMs),
    read,
  };
}

export function formatShortAgo(tsMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function loadAdminNotifyLog(): AdminNotifyPayload[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ADMIN_NOTIFY_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAdminNotifyLog(items: AdminNotifyPayload[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ADMIN_NOTIFY_LOG_KEY,
      JSON.stringify(items.slice(0, 60))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSeenAdminNotifyIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(ADMIN_SEEN_NOTIFY_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(
      Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    );
  } catch {
    return new Set();
  }
}

export function saveSeenAdminNotifyIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ADMIN_SEEN_NOTIFY_KEY,
      JSON.stringify(Array.from(ids).slice(-200))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function encodeUserReportEvent(report: UserReport): string {
  return `${ADMIN_REPORT_PREFIX}${JSON.stringify(report)}`;
}

export function encodeReportStatusEvent(update: ReportStatusUpdate): string {
  return `${ADMIN_REPORT_STATUS_PREFIX}${JSON.stringify(update)}`;
}

export function decodeUserReportMessage(body?: string | null): UserReport | null {
  if (!body || typeof body !== 'string' || !body.startsWith(ADMIN_REPORT_PREFIX)) {
    return null;
  }
  const raw = body.slice(ADMIN_REPORT_PREFIX.length).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UserReport>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.id !== 'string' || !parsed.id.trim()) return null;
    if (typeof parsed.targetId !== 'string' || !parsed.targetId.trim()) return null;
    return {
      id: parsed.id,
      targetType:
        parsed.targetType === 'user' || parsed.targetType === 'chat'
          ? parsed.targetType
          : 'pin',
      targetId: parsed.targetId,
      targetLabel:
        typeof parsed.targetLabel === 'string' ? parsed.targetLabel : parsed.targetId,
      ...(typeof parsed.targetHandle === 'string'
        ? { targetHandle: parsed.targetHandle }
        : {}),
      reason: typeof parsed.reason === 'string' ? parsed.reason : 'Other',
      ...(typeof parsed.details === 'string' && parsed.details.trim()
        ? { details: parsed.details.trim() }
        : {}),
      reporterHandle: normalizeHandleKey(parsed.reporterHandle) || 'anonymous',
      status:
        parsed.status === 'resolved' || parsed.status === 'dismissed'
          ? parsed.status
          : 'open',
      createdAtMs:
        typeof parsed.createdAtMs === 'number' && Number.isFinite(parsed.createdAtMs)
          ? parsed.createdAtMs
          : Date.now(),
      ...(typeof parsed.resolvedAtMs === 'number'
        ? { resolvedAtMs: parsed.resolvedAtMs }
        : {}),
      ...(typeof parsed.resolvedBy === 'string'
        ? { resolvedBy: parsed.resolvedBy }
        : {}),
    };
  } catch {
    return null;
  }
}

export function decodeReportStatusMessage(
  body?: string | null
): ReportStatusUpdate | null {
  if (
    !body ||
    typeof body !== 'string' ||
    !body.startsWith(ADMIN_REPORT_STATUS_PREFIX)
  ) {
    return null;
  }
  const raw = body.slice(ADMIN_REPORT_STATUS_PREFIX.length).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ReportStatusUpdate>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.reportId !== 'string' || !parsed.reportId.trim()) return null;
    return {
      reportId: parsed.reportId,
      status:
        parsed.status === 'resolved' || parsed.status === 'dismissed'
          ? parsed.status
          : 'open',
      resolvedAtMs:
        typeof parsed.resolvedAtMs === 'number' && Number.isFinite(parsed.resolvedAtMs)
          ? parsed.resolvedAtMs
          : Date.now(),
      ...(typeof parsed.resolvedBy === 'string'
        ? { resolvedBy: parsed.resolvedBy }
        : {}),
    };
  } catch {
    return null;
  }
}

export function reconcileUserReportMessages(
  current: UserReport[],
  msgs: { body?: string | null }[]
): UserReport[] {
  const byId = new Map<string, UserReport>();
  for (const r of current) {
    if (r?.id) byId.set(r.id, r);
  }
  for (const m of msgs) {
    const report = decodeUserReportMessage(m.body);
    if (report) {
      const existing = byId.get(report.id);
      if (!existing) {
        byId.set(report.id, report);
      } else {
        const existingMs = existing.resolvedAtMs ?? 0;
        const incomingMs = report.resolvedAtMs ?? 0;
        if (incomingMs >= existingMs) {
          byId.set(report.id, { ...existing, ...report });
        }
      }
      continue;
    }
    const statusUpd = decodeReportStatusMessage(m.body);
    if (statusUpd) {
      const existing = byId.get(statusUpd.reportId);
      if (existing && (statusUpd.resolvedAtMs ?? 0) >= (existing.resolvedAtMs ?? 0)) {
        byId.set(statusUpd.reportId, {
          ...existing,
          status: statusUpd.status,
          resolvedAtMs: statusUpd.resolvedAtMs,
          resolvedBy: statusUpd.resolvedBy,
        });
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function loadUserReports(): UserReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ADMIN_REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserReports(reports: UserReport[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ADMIN_REPORTS_KEY,
      JSON.stringify(reports.slice(0, 150))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDismissedAnnouncementId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(DISMISSED_ANNOUNCEMENT_KEY);
  } catch {
    return null;
  }
}

export function saveDismissedAnnouncementId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) {
      window.localStorage.setItem(DISMISSED_ANNOUNCEMENT_KEY, id);
    } else {
      window.localStorage.removeItem(DISMISSED_ANNOUNCEMENT_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadNotifyEveryoneCooldowns(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(EVERYONE_COOLDOWN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveNotifyEveryoneCooldown(handle: string, untilMs: number): Record<string, number> {
  const key = normalizeHandleKey(handle);
  const map = loadNotifyEveryoneCooldowns();
  if (key) {
    map[key] = untilMs;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EVERYONE_COOLDOWN_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  }
  return map;
}

export function formatCooldownRemaining(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
